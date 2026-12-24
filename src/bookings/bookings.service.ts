import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { rm } from 'node:fs/promises';
import { Repository } from 'typeorm';
import { DealStatus, NotificationType, ReceiptValidation } from '../common/enums/index.js';
import { Deal } from '../deals/entities/deal.entity.js';
import { summarizeOcr } from '../documents/ocr-summary.js';
import { Receipt } from '../documents/entities/receipt.entity.js';
import { ReceiptAnalysisService } from '../documents/receipt-analysis.service.js';
import { NotificationsService } from '../notifications/notifications.service.js';
import { PlansService } from '../plans/plans.service.js';
import { VendorBlockedDate } from '../vendors/entities/vendor-blocked-date.entity.js';
import { buildSteps, resolveState, type BookingState } from './booking-state.js';

/** Rekening vendor hanya dibuka setelah tanggal disetujui. */
const SHOW_PAYMENT: BookingState[] = [
  'tanggal_disetujui', 'menunggu_verifikasi_pembayaran', 'bukti_ditolak', 'terkonfirmasi',
];

@Injectable()
export class BookingsService {
  constructor(
    @InjectRepository(Deal) private readonly deals: Repository<Deal>,
    @InjectRepository(Receipt) private readonly receipts: Repository<Receipt>,
    @InjectRepository(VendorBlockedDate) private readonly blocked: Repository<VendorBlockedDate>,
    private readonly plansService: PlansService,
    private readonly notifications: NotificationsService,
    private readonly analysis: ReceiptAnalysisService,
  ) {}

  /** Untuk kalender di form booking: apakah tanggal masih kosong di vendor? */
  async availability(vendorId: string, date: string) {
    const day = date.slice(0, 10);
    const booked = await this.deals.exists({
      where: [
        { vendorId, eventDate: day, status: DealStatus.ACCEPTED },
        { vendorId, eventDate: day, status: DealStatus.CONFIRMED },
      ],
    });
    const blocked = await this.blocked.exists({ where: { vendorId, date: day } });
    return {
      vendorId,
      date: day,
      available: !booked && !blocked,
      reason: booked ? 'booked' : blocked ? 'blocked' : null,
    };
  }

  async list(userId: string, planId: string) {
    await this.plansService.assertMember(userId, planId);
    const deals = await this.deals
      .createQueryBuilder('d')
      .innerJoinAndSelect('d.vendor', 'v')
      .leftJoinAndSelect('d.package', 'p')
      .innerJoin('d.planNeed', 'n')
      .where('n.planId = :planId', { planId })
      .orderBy('d.createdAt', 'DESC')
      .getMany();
    const latest = await this.latestReceipts(deals.map((d) => d.id));

    return deals.map((d) => {
      const state = resolveState(d, latest.get(d.id));
      return {
        id: d.id,
        bookingCode: d.bookingCode,
        vendorName: d.vendor.storeName,
        packageName: d.package?.name ?? null,
        eventDate: d.eventDate,
        amount: d.amount,
        state,
        confirmDeadline: state === 'tanggal_disetujui' || state === 'bukti_ditolak' ? d.confirmDeadline : null,
      };
    });
  }

  async detail(userId: string, id: string) {
    const { deal, receipt } = await this.load(userId, id);
    const state = resolveState(deal, receipt);

    return {
      id: deal.id,
      bookingCode: deal.bookingCode,
      state,
      steps: buildSteps(state),
      eventDate: deal.eventDate,
      rejectReason: deal.rejectReason,
      confirmDeadline: deal.confirmDeadline,
      confirmedAt: deal.confirmedAt,
      canReschedule: state === 'tanggal_ditolak',
      canUploadProof: state === 'tanggal_disetujui' || state === 'bukti_ditolak',
      totalCost: deal.amount,
      conversationId: deal.conversationId,
      vendor: {
        id: deal.vendor.id,
        storeName: deal.vendor.storeName,
        logoUrl: deal.vendor.logoUrl,
        city: deal.vendor.city,
      },
      package: deal.package
        ? {
            id: deal.package.id,
            name: deal.package.name,
            price: deal.package.price,
            priceUnit: deal.package.priceUnit,
            minGuests: deal.package.minGuests,
            maxGuests: deal.package.maxGuests,
            imageUrl: deal.package.imageUrl,
          }
        : null,
      form: {
        groomName: deal.groomName,
        brideName: deal.brideName,
        whatsapp: deal.whatsapp,
        contactEmail: deal.contactEmail,
        guestCount: deal.guestCount,
        province: deal.province,
        city: deal.city,
        district: deal.district,
        addressLine: deal.addressLine,
        addressDetail: deal.addressDetail,
        notes: deal.notes,
      },
      payment: SHOW_PAYMENT.includes(state)
        ? {
            bankName: deal.vendor.bankName,
            accountNumber: deal.vendor.bankAccountNumber,
            accountHolder: deal.vendor.bankAccountHolder,
            ready: Boolean(deal.vendor.bankName && deal.vendor.bankAccountNumber),
          }
        : null,
      receipt: receipt
        ? {
            id: receipt.id,
            validationStatus: receipt.validationStatus,
            validationNote: receipt.validationNote,
            fileUrl: `/api/v1/documents/receipts/${receipt.id}/file`,
            uploadedAt: receipt.createdAt,
            analysis: summarizeOcr(receipt.ocrResult),
          }
        : null,
    };
  }

  /** Tombol "Kirim Bukti Pembayaran". */
  async uploadProof(userId: string, id: string, file?: Express.Multer.File) {
    if (!file) throw new BadRequestException('File gambar (jpg, png, webp; maks 5 MB) wajib diunggah');
    try {
      const { deal, receipt } = await this.load(userId, id);
      const state = resolveState(deal, receipt);
      if (state === 'menunggu_verifikasi_pembayaran') {
        throw new ConflictException('Bukti pembayaran sebelumnya masih menunggu validasi vendor');
      }
      if (state !== 'tanggal_disetujui' && state !== 'bukti_ditolak') {
        throw new ConflictException('Bukti pembayaran belum bisa diunggah pada status booking ini');
      }
      if (deal.confirmDeadline && deal.confirmDeadline < new Date()) {
        throw new ConflictException('Batas waktu pembayaran sudah terlewat');
      }

      // Proses dulu lewat layanan PCD (preprocessing -> OCR -> ekstraksi -> cocokkan nominal/penerima).
      // Hasilnya tidak pernah menolak bukti; bila layanan mati bukti tetap diteruskan ke vendor.
      const result = await this.analysis.analyze(file.path, file.mimetype, {
        amount: deal.amount != null ? Number(deal.amount) : null,
        name: [deal.vendor.bankAccountHolder, deal.vendor.storeName].filter(Boolean).join('|') || null,
      });
      const processedPath = result
        ? await this.analysis.saveProcessed(file.path, result.processed_image_b64).catch(() => null)
        : null;
      let stored: Record<string, unknown> | null = null;
      if (result) {
        stored = { ...result } as unknown as Record<string, unknown>;
        delete stored.processed_image_b64; // citra disimpan sebagai file, bukan di JSON
      }
      const detected = result?.data.nominal ?? null;

      const saved = await this.receipts.save(
        this.receipts.create({
          planNeedId: deal.planNeedId,
          dealId: deal.id,
          uploadedById: userId,
          imagePath: file.path,
          processedImagePath: processedPath,
          validationStatus: ReceiptValidation.PENDING,
          isConfirmed: true,
          amount: deal.amount,
          ocrRawText: result?.ocr.raw_text ?? null,
          ocrAmount: detected != null && detected < 1e12 ? detected : null,
          ocrDate: result?.tanggal_iso ?? null,
          ocrRecipient: result?.data.penerima?.slice(0, 150) ?? null,
          ocrResult: stored,
        }),
      );
      const check = !result
        ? ''
        : result.needs_review
          ? ' (pemeriksaan otomatis: perlu dicek manual)'
          : ' (pemeriksaan otomatis: sesuai)';
      await this.notifications.notify(deal.vendor.userId, {
        type: NotificationType.DOCUMENT,
        title: 'Bukti pembayaran baru',
        body: `${deal.bookingCode ?? 'Booking'} menunggu validasi pembayaran Anda${check}`,
        data: { dealId: deal.id, receiptId: saved.id },
      });
      return this.detail(userId, id);
    } catch (err) {
      await rm(file.path, { force: true }); // jangan tinggalkan file yatim
      throw err;
    }
  }

  // ---------------------------------------------------------------- helper

  private async load(userId: string, id: string) {
    const deal = await this.deals.findOne({
      where: { id },
      relations: { vendor: true, package: true, planNeed: true },
    });
    if (!deal) throw new NotFoundException('Booking tidak ditemukan');
    await this.plansService.assertMember(userId, deal.planNeed.planId);
    const receipt = (await this.latestReceipts([deal.id])).get(deal.id) ?? null;
    return { deal, receipt };
  }

  private async latestReceipts(dealIds: string[]) {
    const map = new Map<string, Receipt>();
    if (!dealIds.length) return map;
    const rows = await this.receipts
      .createQueryBuilder('r')
      .where('r.dealId IN (:...ids)', { ids: dealIds })
      .orderBy('r.createdAt', 'DESC')
      .getMany();
    for (const r of rows) if (r.dealId && !map.has(r.dealId)) map.set(r.dealId, r);
    return map;
  }
}