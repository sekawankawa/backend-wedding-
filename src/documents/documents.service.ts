import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { rm } from 'node:fs/promises';
import { DataSource, Repository } from 'typeorm';
import { resolveState, type BookingState } from '../bookings/booking-state.js';
import { DealStatus, MessageType, NeedStatus, NotificationType, ReceiptValidation } from '../common/enums/index.js';
import { Message } from '../chat/entities/message.entity.js';
import { summarizeOcr } from './ocr-summary.js';
import { Deal } from '../deals/entities/deal.entity.js';
import { NotificationsService } from '../notifications/notifications.service.js';
import { PlanMember } from '../plans/entities/plan-member.entity.js';
import { Vendor } from '../vendors/entities/vendor.entity.js';
import { PlanNeed } from '../plans/entities/plan-need.entity.js';
import { PlansService } from '../plans/plans.service.js';
import type { ConfirmReceiptDto } from './dto/confirm-receipt.dto.js';
import type { CreateDocumentTaskDto } from './dto/create-document-task.dto.js';
import type { UpdateDocumentTaskDto } from './dto/update-document-task.dto.js';
import type { UploadReceiptDto } from './dto/upload-receipt.dto.js';
import type { UploadDocumentScanDto } from './dto/upload-document-scan.dto.js';
import type { ValidateReceiptDto } from './dto/validate-receipt.dto.js';
import { DocumentTask } from './entities/document-task.entity.js';
import { Receipt } from './entities/receipt.entity.js';
import { DocumentScan } from './entities/document-scan.entity.js';

const RESUBMIT_WINDOW_MS = 3 * 24 * 60 * 60 * 1000; // 3 hari unggah ulang setelah bukti ditolak

@Injectable()
export class DocumentsService {
  constructor(
    @InjectRepository(DocumentTask) private readonly tasks: Repository<DocumentTask>,
    @InjectRepository(Receipt) private readonly receipts: Repository<Receipt>,
    @InjectRepository(DocumentScan) private readonly scans: Repository<DocumentScan>,
    @InjectRepository(PlanNeed) private readonly needs: Repository<PlanNeed>,
    @InjectRepository(Deal) private readonly deals: Repository<Deal>,
    @InjectRepository(Vendor) private readonly vendors: Repository<Vendor>,
    @InjectRepository(PlanMember) private readonly members: Repository<PlanMember>,
    private readonly plansService: PlansService,
    private readonly notifications: NotificationsService,
    private readonly dataSource: DataSource,
  ) {}

  // ---------------------------------------------------------------- checklist berkas

  async createTask(userId: string, dto: CreateDocumentTaskDto) {
    await this.plansService.assertMember(userId, dto.planId);
    return this.tasks.save(
      this.tasks.create({
        planId: dto.planId,
        title: dto.title,
        description: dto.description ?? null,
        dueDate: dto.dueDate ?? null,
      }),
    );
  }

  async listTasks(userId: string, planId: string) {
    await this.plansService.assertMember(userId, planId);
    const tasks = await this.tasks.find({
      where: { planId },
      relations: { scans: true },
      order: { isDone: 'ASC', dueDate: 'ASC' },
    });
    return tasks.map((task) => ({
      id: task.id,
      planId: task.planId,
      title: task.title,
      description: task.description,
      dueDate: task.dueDate,
      isDone: task.isDone,
      completedAt: task.completedAt,
      scans: (task.scans ?? []).map((scan) => ({
        id: scan.id,
        pageNumber: scan.pageNumber,
        createdAt: scan.createdAt,
        fileUrl: `/api/v1/documents/scans/${scan.id}/file`,
      })),
    }));
  }

  async uploadDocumentScan(
    userId: string,
    dto: UploadDocumentScanDto,
    file?: Express.Multer.File,
  ) {
    if (!file) throw new BadRequestException('File gambar (jpg, png, webp; maks 5 MB) wajib diunggah');
    try {
      const task = await this.findTask(userId, dto.taskId);
      const scan = await this.scans.save(
        this.scans.create({
          taskId: task.id,
          imagePath: file.path,
          pageNumber: dto.pageNumber,
        }),
      );
      task.isDone = true;
      task.completedAt = new Date();
      await this.tasks.save(task);
      return {
        id: scan.id,
        taskId: scan.taskId,
        pageNumber: scan.pageNumber,
        createdAt: scan.createdAt,
        ocrStatus: 'not_configured',
      };
    } catch (err) {
      await rm(file.path, { force: true });
      throw err;
    }
  }

  async updateTask(userId: string, id: string, dto: UpdateDocumentTaskDto) {
    const task = await this.findTask(userId, id);
    const { isDone, ...fields } = dto;
    Object.assign(task, fields);
    if (isDone !== undefined && isDone !== task.isDone) {
      task.isDone = isDone;
      task.completedAt = isDone ? new Date() : null;
    }
    return this.tasks.save(task);
  }

  async removeTask(userId: string, id: string) {
    await this.tasks.remove(await this.findTask(userId, id));
  }

  private async findTask(userId: string, id: string) {
    const task = await this.tasks.findOne({ where: { id } });
    if (!task) throw new NotFoundException('Tugas berkas tidak ditemukan');
    await this.plansService.assertMember(userId, task.planId);
    return task;
  }

  // ---------------------------------------------------------------- bukti transaksi

  async uploadReceipt(userId: string, dto: UploadReceiptDto, file?: Express.Multer.File) {
    if (!file) throw new BadRequestException('File gambar (jpg, png, webp; maks 5 MB) wajib diunggah');

    try {
      const need = await this.needs.findOne({ where: { id: dto.planNeedId } });
      if (!need) throw new NotFoundException('Kebutuhan tidak ditemukan');
      await this.plansService.assertMember(userId, need.planId);

      let deal: Deal | null = null;
      if (dto.dealId) {
        deal = await this.deals.findOne({
          where: { id: dto.dealId, planNeedId: need.id },
          relations: { vendor: true },
        });
        if (!deal) {
          throw new BadRequestException('Kesepakatan tidak cocok dengan kebutuhan ini');
        }
      }

      // OCR belum dihubungkan: kolom ocr_* dibiarkan kosong, user mengisi manual lewat /confirm
      const receipt = await this.receipts.save(
        this.receipts.create({
          planNeedId: need.id,
          dealId: dto.dealId ?? null,
          uploadedById: userId,
          imagePath: file.path,
        }),
      );

      if (deal?.vendor?.userId) {
        await this.notifications.notify(deal.vendor.userId, {
          type: NotificationType.DOCUMENT,
          title: 'Bukti pembayaran baru',
          body: 'Ada bukti transfer yang menunggu validasi Anda',
          data: { dealId: deal.id, receiptId: receipt.id },
        });
      }

      return {
        id: receipt.id,
        planNeedId: receipt.planNeedId,
        dealId: receipt.dealId,
        isConfirmed: receipt.isConfirmed,
        validationStatus: receipt.validationStatus,
        ocrStatus: 'not_configured',
        createdAt: receipt.createdAt,
      };
    } catch (err) {
      await rm(file.path, { force: true }); // jangan tinggalkan file yatim
      throw err;
    }
  }

  async listReceipts(userId: string, planId: string) {
    await this.plansService.assertMember(userId, planId);
    const receipts = await this.receipts
      .createQueryBuilder('r')
      .innerJoin('r.planNeed', 'n')
      .where('n.planId = :planId', { planId })
      .orderBy('r.createdAt', 'DESC')
      .getMany();
    return receipts.map((receipt) => ({
      id: receipt.id,
      planNeedId: receipt.planNeedId,
      dealId: receipt.dealId,
      amount: receipt.amount,
      transactionDate: receipt.transactionDate,
      recipientName: receipt.recipientName,
      ocrRawText: receipt.ocrRawText,
      ocrAmount: receipt.ocrAmount,
      ocrDate: receipt.ocrDate,
      ocrRecipient: receipt.ocrRecipient,
      isConfirmed: receipt.isConfirmed,
      validationStatus: receipt.validationStatus,
      validationNote: receipt.validationNote,
      validatedAt: receipt.validatedAt,
      createdAt: receipt.createdAt,
    }));
  }

  async listVendorReceipts(vendorUserId: string) {
    const vendor = await this.vendors.findOne({ where: { userId: vendorUserId } });
    if (!vendor) throw new NotFoundException('Profil vendor tidak ditemukan');

    const receipts = await this.receipts
      .createQueryBuilder('r')
      .innerJoinAndSelect('r.deal', 'd')
      .innerJoinAndSelect('r.planNeed', 'n')
      .innerJoinAndSelect('n.plan', 'p')
      .innerJoinAndSelect('r.uploadedBy', 'u')
      .where('d.vendorId = :vendorId', { vendorId: vendor.id })
      .orderBy('r.createdAt', 'DESC')
      .getMany();

    return receipts.map((receipt) => ({
      id: receipt.id,
      dealId: receipt.dealId,
      planNeedId: receipt.planNeedId,
      planTitle: receipt.planNeed.plan.title,
      needStatus: receipt.planNeed.status,
      uploadedBy: {
        id: receipt.uploadedBy.id,
        name: receipt.uploadedBy.name,
      },
      amount: receipt.amount,
      transactionDate: receipt.transactionDate,
      recipientName: receipt.recipientName,
      ocrRawText: receipt.ocrRawText,
      ocrAmount: receipt.ocrAmount,
      ocrDate: receipt.ocrDate,
      ocrRecipient: receipt.ocrRecipient,
      ocrAnalysis: summarizeOcr(receipt.ocrResult),
      isConfirmed: receipt.isConfirmed,
      validationStatus: receipt.validationStatus,
      validationNote: receipt.validationNote,
      createdAt: receipt.createdAt,
    }));
  }

  async validateReceipt(vendorUserId: string, id: string, dto: ValidateReceiptDto) {
    const vendor = await this.vendors.findOne({ where: { userId: vendorUserId } });
    if (!vendor) throw new NotFoundException('Profil vendor tidak ditemukan');

    const receipt = await this.receipts.findOne({
      where: { id },
      relations: { deal: true, planNeed: true },
    });
    if (!receipt || !receipt.deal || receipt.deal.vendorId !== vendor.id) {
      throw new NotFoundException('Bukti transaksi tidak ditemukan');
    }
    if (!receipt.isConfirmed) {
      throw new ConflictException('Pengguna belum mengonfirmasi data bukti transaksi');
    }
    if (receipt.validationStatus !== ReceiptValidation.PENDING) {
      throw new ConflictException('Bukti transaksi sudah divalidasi');
    }
    // hanya booking yang tanggalnya sudah disetujui yang boleh divalidasi (bukan yang dibatalkan/ditolak)
    if (receipt.deal.status !== DealStatus.ACCEPTED) {
      throw new ConflictException('Booking ini tidak sedang menunggu validasi pembayaran');
    }

    const conversationId = receipt.deal.conversationId; // dipakai di dalam transaksi (narrowing hilang di closure)
    receipt.validationStatus = dto.status;
    receipt.validationNote = dto.note ?? null;
    receipt.validatedAt = new Date();

    await this.dataSource.transaction(async (manager) => {
      await manager.save(Receipt, receipt);
      if (dto.status === ReceiptValidation.VALID) {
        await manager.update(Deal, receipt.dealId!, {
          status: DealStatus.CONFIRMED,
          confirmedAt: receipt.validatedAt,
        });
        // pembayaran valid → kebutuhan naik ke "bukti terunggah"
        await manager.update(PlanNeed, receipt.planNeedId, { status: NeedStatus.BUKTI_TERUNGGAH });
      } else {
        // bukti ditolak → beri waktu baru supaya user bisa unggah ulang (dan cron tidak langsung membatalkan)
        await manager.update(Deal, receipt.dealId!, {
          confirmDeadline: new Date(Date.now() + RESUBMIT_WINDOW_MS),
        });
      }
      await manager.insert(Message, {
        conversationId: conversationId,
        senderId: vendorUserId,
        type: MessageType.SYSTEM,
        content:
          dto.status === ReceiptValidation.VALID
            ? 'Vendor memvalidasi pembayaran. Booking terkonfirmasi'
            : `Vendor menolak bukti pembayaran${dto.note?.trim() ? `: ${dto.note.trim()}` : ''}. Silakan unggah ulang`,
      });
    });

    const memberIds = (await this.members.find({ where: { planId: receipt.planNeed.planId } })).map((m) => m.userId);
    await this.notifications.notify(
      memberIds,
      dto.status === ReceiptValidation.VALID
        ? {
            type: NotificationType.DEAL,
            title: 'Booking terkonfirmasi',
            body: `${vendor.storeName} telah memvalidasi pembayaranmu`,
            data: { dealId: receipt.deal.id },
          }
        : {
            type: NotificationType.DOCUMENT,
            title: 'Bukti pembayaran ditolak',
            body: dto.note?.trim() || 'Bukti pembayaran ditolak. Silakan unggah ulang.',
            data: { dealId: receipt.deal.id },
          },
    );

    return {
      id: receipt.id,
      validationStatus: receipt.validationStatus,
      validationNote: receipt.validationNote,
      validatedAt: receipt.validatedAt,
      dealStatus: dto.status === ReceiptValidation.VALID
        ? DealStatus.CONFIRMED
        : receipt.deal.status,
    };
  }

  async getVendorReceiptFile(vendorUserId: string, id: string) {
    const vendor = await this.vendors.findOne({ where: { userId: vendorUserId } });
    if (!vendor) throw new NotFoundException('Profil vendor tidak ditemukan');

    const receipt = await this.receipts.findOne({
      where: { id },
      relations: { deal: true },
    });
    if (!receipt || !receipt.deal || receipt.deal.vendorId !== vendor.id) {
      throw new NotFoundException('Bukti transaksi tidak ditemukan');
    }
    return { path: receipt.imagePath, mimeType: this.mimeOf(receipt.imagePath) };
  }

  /** User mengoreksi hasil bacaan lalu mengonfirmasi. Jika kebutuhan sudah disepakati, statusnya naik jadi bukti_terunggah. */
  async confirmReceipt(userId: string, id: string, dto: ConfirmReceiptDto) {
    const receipt = await this.receipts.findOne({ where: { id }, relations: { planNeed: true } });
    if (!receipt) throw new NotFoundException('Bukti transaksi tidak ditemukan');
    await this.plansService.assertMember(userId, receipt.planNeed.planId);
    if (receipt.isConfirmed) throw new ConflictException('Bukti transaksi sudah dikonfirmasi');

    await this.dataSource.transaction(async (m) => {
      await m.update(Receipt, id, {
        amount: dto.amount,
        transactionDate: dto.transactionDate,
        recipientName: dto.recipientName,
        isConfirmed: true,
      });
      if (receipt.planNeed.status === NeedStatus.DISEPAKATI) {
        await m.update(PlanNeed, receipt.planNeed.id, { status: NeedStatus.BUKTI_TERUNGGAH });
      }
    });
    return this.receipts.findOneOrFail({ where: { id } });
  }

  // ---------------------------------------------------------------- ringkasan & akses file

  /**
   * Layar Dokumen: progres gabungan ("2 dari 4 tugas sudah dipindai"), daftar berkas pernikahan,
   * dan "Validasi akhir booking" (bukti transfer per booking beserta status validasi vendor).
   */
  async overview(userId: string, planId: string) {
    const documents = await this.listTasks(userId, planId);
    const booking = await this.bookingProgress(planId);

    const docsDone = documents.filter((d) => d.isDone).length;
    const proofDone = booking.filter((b) => b.hasProof).length;
    const total = documents.length + booking.length;
    const done = docsDone + proofDone;

    return {
      progress: { total, done, percent: total ? Math.round((done / total) * 100) : 0 },
      documents: {
        saved: docsDone,
        total: documents.length,
        items: documents.map((d) => ({
          ...d,
          scanCount: d.scans.length,
          subtitle: d.isDone ? `Sudah dipindai · ${d.scans.length} halaman tersimpan` : 'Belum dipindai',
        })),
      },
      booking: { saved: proofDone, total: booking.length, items: booking },
    };
  }

  /** Booking yang sudah disetujui vendor beserta bukti transfer terakhir dan status validasinya. */
  private async bookingProgress(planId: string) {
    const deals = await this.deals
      .createQueryBuilder('d')
      .innerJoinAndSelect('d.vendor', 'v')
      .leftJoinAndSelect('d.package', 'p')
      .innerJoin('d.planNeed', 'n')
      .where('n.planId = :planId', { planId })
      .andWhere('d.status IN (:...s)', { s: [DealStatus.ACCEPTED, DealStatus.CONFIRMED] })
      .orderBy('d.createdAt', 'DESC')
      .getMany();
    if (!deals.length) return [];

    const rows = await this.receipts
      .createQueryBuilder('r')
      .where('r.dealId IN (:...ids)', { ids: deals.map((d) => d.id) })
      .orderBy('r.createdAt', 'DESC')
      .getMany();
    const latest = new Map<string, Receipt>();
    for (const r of rows) if (r.dealId && !latest.has(r.dealId)) latest.set(r.dealId, r);

    const banner: Record<BookingState, { title: string; message: string }> = {
      menunggu_validasi_tanggal: { title: 'Menunggu validasi tanggal', message: 'Vendor belum merespons tanggalmu.' },
      tanggal_ditolak: { title: 'Tanggal ditolak', message: 'Ajukan tanggal lain untuk melanjutkan.' },
      tanggal_disetujui: { title: 'Belum ada bukti transfer', message: 'Unggah bukti pembayaran sebelum batas konfirmasi.' },
      menunggu_verifikasi_pembayaran: { title: 'Menunggu validasi vendor', message: 'Booking belum terkonfirmasi.' },
      bukti_ditolak: { title: 'Bukti ditolak vendor', message: 'Unggah ulang bukti pembayaran.' },
      terkonfirmasi: { title: 'Booking terkonfirmasi', message: 'Pembayaranmu sudah divalidasi vendor.' },
      dibatalkan: { title: 'Booking dibatalkan', message: 'Booking ini tidak lagi aktif.' },
    };

    return deals.map((d) => {
      const receipt = latest.get(d.id) ?? null;
      const state = resolveState(d, receipt);
      return {
        dealId: d.id,
        bookingCode: d.bookingCode,
        packageName: d.package?.name ?? null,
        vendorName: d.vendor.storeName,
        state,
        hasProof: receipt !== null,
        subtitle: receipt ? 'Sudah dipindai · bukti terkirim' : 'Belum ada bukti transfer',
        banner: {
          ...banner[state],
          message: receipt?.validationNote && state === 'bukti_ditolak' ? receipt.validationNote : banner[state].message,
        },
        confirmDeadline: d.confirmDeadline,
        receiptId: receipt?.id ?? null,
        receiptFileUrl: receipt ? `/api/v1/documents/receipts/${receipt.id}/file` : null,
      };
    });
  }

  /** File hasil scan berkas ("Lihat hasil"). Hanya anggota rencana. */
  async getScanFile(userId: string, scanId: string) {
    const scan = await this.scans.findOne({ where: { id: scanId }, relations: { task: true } });
    if (!scan) throw new NotFoundException('Hasil scan tidak ditemukan');
    await this.plansService.assertMember(userId, scan.task.planId);
    return { path: scan.imagePath, mimeType: this.mimeOf(scan.imagePath) };
  }

  /** File bukti transfer untuk pemiliknya. */
  async getReceiptFile(userId: string, id: string) {
    const receipt = await this.receipts.findOne({ where: { id }, relations: { planNeed: true } });
    if (!receipt) throw new NotFoundException('Bukti transaksi tidak ditemukan');
    await this.plansService.assertMember(userId, receipt.planNeed.planId);
    return { path: receipt.imagePath, mimeType: this.mimeOf(receipt.imagePath) };
  }

  private mimeOf(path: string) {
    const ext = path.toLowerCase().split('.').pop();
    return ext === 'png' ? 'image/png' : ext === 'webp' ? 'image/webp' : 'image/jpeg';
  }
}