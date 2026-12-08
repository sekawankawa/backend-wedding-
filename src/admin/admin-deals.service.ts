import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Message } from '../chat/entities/message.entity.js';
import { Deal } from '../deals/entities/deal.entity.js';
import { Receipt } from '../documents/entities/receipt.entity.js';
import { PlanMember } from '../plans/entities/plan-member.entity.js';
import { paginate } from '../common/utils/paginate.js';
import { AdminAuditService } from './admin-audit.service.js';
import type { QueryAdminDealDto, QueryAdminMessagesDto } from './dto/admin.dto.js';

const couple = (d: { brideName: string | null; groomName: string | null }) =>
  d.brideName && d.groomName ? `${d.brideName} & ${d.groomName}` : (d.brideName ?? d.groomName ?? null);

const mimeOf = (path: string) => {
  const ext = path.toLowerCase().split('.').pop();
  return ext === 'png' ? 'image/png' : ext === 'webp' ? 'image/webp' : 'image/jpeg';
};

/** Pemantauan booking dan bahan penanganan sengketa. Akses ke chat dan bukti transfer selalu dicatat di audit log. */
@Injectable()
export class AdminDealsService {
  constructor(
    @InjectRepository(Deal) private readonly deals: Repository<Deal>,
    @InjectRepository(Message) private readonly messages: Repository<Message>,
    @InjectRepository(Receipt) private readonly receipts: Repository<Receipt>,
    @InjectRepository(PlanMember) private readonly members: Repository<PlanMember>,
    private readonly audit: AdminAuditService,
  ) {}

  /** GET /admin/deals: semua booking di seluruh platform. */
  async list(query: QueryAdminDealDto) {
    const qb = this.deals
      .createQueryBuilder('d')
      .innerJoinAndSelect('d.vendor', 'v')
      .leftJoinAndSelect('d.package', 'p')
      .innerJoin('d.planNeed', 'n')
      .addSelect(['n.id', 'n.planId'])
      .orderBy('d.createdAt', 'DESC')
      .skip((query.page - 1) * query.limit)
      .take(query.limit);

    if (query.status) qb.andWhere('d.status = :status', { status: query.status });
    if (query.vendorId) qb.andWhere('d.vendorId = :vendorId', { vendorId: query.vendorId });
    if (query.planId) qb.andWhere('n.planId = :planId', { planId: query.planId });
    if (query.from) qb.andWhere('d.createdAt >= :from', { from: query.from });
    if (query.to) {
      // "2026-12-31" tanpa jam berarti sampai akhir hari itu
      const to = query.to.length === 10 ? `${query.to}T23:59:59.999` : query.to;
      qb.andWhere('d.createdAt <= :to', { to });
    }
    if (query.search) {
      qb.andWhere(
        '(d.bookingCode ILIKE :s OR v.storeName ILIKE :s OR d.groomName ILIKE :s OR d.brideName ILIKE :s)',
        { s: `%${query.search}%` },
      );
    }

    const [rows, total] = await qb.getManyAndCount();
    return paginate(
      rows.map((d) => ({
        id: d.id,
        bookingCode: d.bookingCode,
        status: d.status,
        couple: couple(d),
        vendor: { id: d.vendor.id, storeName: d.vendor.storeName },
        packageName: d.package?.name ?? null,
        eventDate: d.eventDate,
        guestCount: d.guestCount,
        amount: d.amount,
        confirmDeadline: d.confirmDeadline,
        confirmedAt: d.confirmedAt,
        createdAt: d.createdAt,
      })),
      total,
      query.page,
      query.limit,
    );
  }

  /** GET /admin/deals/:id: detail lengkap untuk menangani sengketa, termasuk pihak terkait dan kronologi. */
  async detail(adminId: string, id: string) {
    const deal = await this.deals.findOne({
      where: { id },
      relations: { vendor: true, package: true, planNeed: { category: true } },
    });
    if (!deal) throw new NotFoundException('Booking tidak ditemukan');
    await this.audit.log(adminId, 'deal.view', 'deal', id, { bookingCode: deal.bookingCode });

    const planId = deal.planNeed.planId;
    const [members, receipts, messageCount] = await Promise.all([
      this.members.find({ where: { planId }, relations: { user: true } }),
      this.receipts.find({ where: { dealId: id }, order: { createdAt: 'ASC' } }),
      this.messages.count({ where: { conversationId: deal.conversationId } }),
    ]);

    const timeline = [
      { at: deal.createdAt, event: 'booking_dibuat', detail: `Pengajuan untuk tanggal ${deal.eventDate.slice(0, 10)}` },
      deal.respondedAt && {
        at: deal.respondedAt,
        event: 'vendor_merespons',
        detail: deal.rejectReason ? `Ditolak: ${deal.rejectReason}` : 'Tanggal disetujui',
      },
      ...receipts.flatMap((r) => [
        { at: r.createdAt, event: 'bukti_diunggah', detail: `Bukti ${r.id}` },
        r.validatedAt && {
          at: r.validatedAt,
          event: r.validationStatus === 'valid' ? 'bukti_divalidasi' : 'bukti_ditolak',
          detail: r.validationNote ?? '',
        },
      ]),
      deal.confirmedAt && { at: deal.confirmedAt, event: 'booking_terkonfirmasi', detail: '' },
    ]
      .filter((e): e is { at: Date; event: string; detail: string } => Boolean(e))
      .sort((a, b) => a.at.getTime() - b.at.getTime());

    return {
      id: deal.id,
      bookingCode: deal.bookingCode,
      status: deal.status,
      eventDate: deal.eventDate,
      amount: deal.amount,
      confirmDeadline: deal.confirmDeadline,
      confirmedAt: deal.confirmedAt,
      rejectReason: deal.rejectReason,
      category: deal.planNeed.category?.name ?? null,
      package: deal.package ? { id: deal.package.id, name: deal.package.name, price: deal.package.price } : null,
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
      vendor: {
        id: deal.vendor.id,
        storeName: deal.vendor.storeName,
        phone: deal.vendor.phone,
        city: deal.vendor.city,
        verificationStatus: deal.vendor.verificationStatus,
        bankName: deal.vendor.bankName,
        bankAccountNumber: deal.vendor.bankAccountNumber,
        bankAccountHolder: deal.vendor.bankAccountHolder,
      },
      customers: members.map((m) => ({
        id: m.user.id,
        name: m.user.name,
        email: m.user.email,
        phone: m.user.phone,
        memberRole: m.memberRole,
      })),
      conversationId: deal.conversationId,
      messageCount,
      receipts: receipts.map((r) => ({
        id: r.id,
        amount: r.amount,
        transactionDate: r.transactionDate,
        recipientName: r.recipientName,
        isConfirmed: r.isConfirmed,
        validationStatus: r.validationStatus,
        validationNote: r.validationNote,
        validatedAt: r.validatedAt,
        uploadedAt: r.createdAt,
        fileUrl: `/api/v1/admin/receipts/${r.id}/file`,
      })),
      timeline,
    };
  }

  /** GET /admin/deals/:id/messages: riwayat chat booking itu, terbaru dulu. Setiap pembukaan dicatat. */
  async messagesOf(adminId: string, dealId: string, query: QueryAdminMessagesDto) {
    const deal = await this.deals.findOne({ where: { id: dealId } });
    if (!deal) throw new NotFoundException('Booking tidak ditemukan');

    const qb = this.messages
      .createQueryBuilder('m')
      .innerJoin('m.sender', 's')
      .addSelect(['s.id', 's.name', 's.role'])
      .where('m.conversationId = :cid', { cid: deal.conversationId })
      .orderBy('m.createdAt', 'DESC')
      .take(query.limit);
    if (query.before) qb.andWhere('m.createdAt < :before', { before: new Date(query.before) });
    const rows = await qb.getMany();

    await this.audit.log(adminId, 'chat.view', 'deal', dealId, {
      conversationId: deal.conversationId,
      count: rows.length,
      before: query.before ?? null,
    });
    return {
      conversationId: deal.conversationId,
      messages: rows.map((m) => ({
        id: m.id,
        type: m.type,
        content: m.content,
        attachmentUrl: m.attachmentUrl,
        createdAt: m.createdAt,
        sender: { id: m.sender.id, name: m.sender.name, role: m.sender.role },
      })),
      nextBefore: rows.length === query.limit ? rows[rows.length - 1].createdAt : null,
    };
  }

  /** GET /admin/receipts/:id/file: gambar bukti transfer. Setiap pembukaan dicatat. */
  async receiptFile(adminId: string, id: string) {
    const receipt = await this.receipts.findOne({ where: { id } });
    if (!receipt) throw new NotFoundException('Bukti transaksi tidak ditemukan');
    await this.audit.log(adminId, 'receipt.view', 'receipt', id, { dealId: receipt.dealId });
    return { path: receipt.imagePath, mimeType: mimeOf(receipt.imagePath) };
  }
}