// vendor-dashboard/vendor-dashboard.service.ts
import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { Message } from '../chat/entities/message.entity.js';
import { DealStatus, MessageType, ReceiptValidation } from '../common/enums/index.js';
import { isUniqueViolation } from '../common/utils/db-errors.js';
import { paginate } from '../common/utils/paginate.js';
import { Deal } from '../deals/entities/deal.entity.js';
import { Receipt } from '../documents/entities/receipt.entity.js';
import { Review } from '../reviews/entities/review-entity.js';
import { VendorBlockedDate } from '../vendors/entities/vendor-blocked-date.entity.js';
import { VendorsService } from '../vendors/vendors.service.js';
import type { BlockDateDto, MonthQueryDto, VendorBookingQueryDto } from './dto/vendor-dashboard.dto.js';

const todayJakarta = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Jakarta' });
const nextMonthStart = (month: string) => {
  const [y, m] = month.split('-').map(Number);
  return m === 12 ? `${y + 1}-01-01` : `${y}-${String(m + 1).padStart(2, '0')}-01`;
};
const couple = (d: { brideName: string | null; groomName: string | null }) =>
  d.brideName && d.groomName ? `${d.brideName} & ${d.groomName}` : (d.brideName ?? d.groomName ?? 'Pelanggan');

@Injectable()
export class VendorDashboardService {
  constructor(
    @InjectRepository(Deal) private readonly deals: Repository<Deal>,
    @InjectRepository(Message) private readonly messages: Repository<Message>,
    @InjectRepository(Receipt) private readonly receipts: Repository<Receipt>,
    @InjectRepository(Review) private readonly reviews: Repository<Review>,
    @InjectRepository(VendorBlockedDate) private readonly blocked: Repository<VendorBlockedDate>,
    private readonly vendorsService: VendorsService,
  ) {}

  /** Layar Beranda Vendor: ringkasan, permintaan booking, aktivitas, dan ulasan. */
  async dashboard(userId: string) {
    const vendor = await this.vendorsService.findMine(userId);
    const today = todayJakarta();

    const stats = await this.deals
      .createQueryBuilder('d')
      .select(`COUNT(*) FILTER (WHERE d.status IN ('pending','accepted','confirmed'))`, 'total')
      .addSelect(`COUNT(*) FILTER (WHERE d.status = 'pending')`, 'pending')
      .addSelect(`COUNT(*) FILTER (WHERE d.status IN ('accepted','confirmed') AND d.event_date >= :today)`, 'active')
      .addSelect(`COUNT(*) FILTER (WHERE d.status = 'confirmed' AND d.event_date < :today)`, 'completed')
      .where('d.vendorId = :vendorId', { vendorId: vendor.id })
      .setParameter('today', today)
      .getRawOne<{ total: string; pending: string; active: string; completed: string }>();

    const pendingDeals = await this.deals.find({
      where: { vendorId: vendor.id, status: DealStatus.PENDING },
      relations: { package: true },
      order: { createdAt: 'ASC' },
      take: 3,
    });

    const latestReviews = await this.reviews.find({
      where: { vendorId: vendor.id },
      relations: { deal: true, user: true },
      order: { createdAt: 'DESC' },
      take: 2,
    });

    const activities = await this.buildActivities(vendor.id, userId);
    return {
      vendor: {
        id: vendor.id,
        storeName: vendor.storeName,
        logoUrl: vendor.logoUrl,
        verificationStatus: vendor.verificationStatus,
        isVerified: vendor.verificationStatus === 'active',
      },
      stats: {
        total: Number(stats?.total ?? 0),
        pending: Number(stats?.pending ?? 0),
        active: Number(stats?.active ?? 0),
        completed: Number(stats?.completed ?? 0),
      },
      bookingRequests: await this.toCards(pendingDeals, userId),
      activities: activities.items,
      unreadChats: activities.unreadChats,
      reviews: {
        ratingAvg: vendor.ratingAvg,
        reviewCount: vendor.reviewCount,
        latest: latestReviews.map((r) => ({
          id: r.id,
          rating: r.rating,
          comment: r.comment,
          createdAt: r.createdAt,
          reviewer: r.deal ? couple(r.deal) : (r.user.nickname ?? r.user.name),
        })),
      },
    };
  }

  /** Daftar booking vendor untuk "Lihat semua", tab Booking, dan riwayat. */
  async listBookings(userId: string, query: VendorBookingQueryDto) {
    const vendor = await this.vendorsService.findMine(userId);
    const today = todayJakarta();
    const qb = this.deals
      .createQueryBuilder('d')
      .leftJoinAndSelect('d.package', 'p')
      .where('d.vendorId = :vendorId', { vendorId: vendor.id })
      .orderBy('d.createdAt', 'DESC')
      .skip((query.page - 1) * query.limit)
      .take(query.limit);

    if (query.status === 'pending') qb.andWhere('d.status = :s', { s: DealStatus.PENDING });
    if (query.status === 'active') {
      qb.andWhere('d.status IN (:...s)', { s: [DealStatus.ACCEPTED, DealStatus.CONFIRMED] }).andWhere(
        'd.eventDate >= :today',
        { today },
      );
    }
    if (query.status === 'completed') {
      qb.andWhere('d.status = :s', { s: DealStatus.CONFIRMED }).andWhere('d.eventDate < :today', { today });
    }
    if (query.status === 'closed') {
      qb.andWhere('d.status IN (:...s)', { s: [DealStatus.REJECTED, DealStatus.CANCELLED] });
    }

    const [rows, total] = await qb.getManyAndCount();
    return paginate(await this.toCards(rows, userId), total, query.page, query.limit);
  }

  // ---------------------------------------------------------------- ketersediaan jadwal

  /** Kalender bulanan vendor: tanggal terisi booking dan tanggal yang diblokir. */
  async availability(userId: string, query: MonthQueryDto) {
    const vendor = await this.vendorsService.findMine(userId);
    const from = `${query.month}-01`;
    const to = nextMonthStart(query.month);

    const booked = await this.deals
      .createQueryBuilder('d')
      .where('d.vendorId = :vid', { vid: vendor.id })
      .andWhere('d.status IN (:...s)', { s: [DealStatus.ACCEPTED, DealStatus.CONFIRMED] })
      .andWhere('d.eventDate >= :from AND d.eventDate < :to', { from, to })
      .getMany();
    const blocked = await this.blocked
      .createQueryBuilder('b')
      .where('b.vendorId = :vid', { vid: vendor.id })
      .andWhere('b.date >= :from AND b.date < :to', { from, to })
      .getMany();

    return [
      ...booked.map((d) => ({
        date: d.eventDate.slice(0, 10),
        status: 'booked' as const,
        dealId: d.id,
        bookingCode: d.bookingCode,
        reason: null as string | null,
      })),
      ...blocked.map((b) => ({
        date: b.date,
        status: 'blocked' as const,
        dealId: null as string | null,
        bookingCode: null as string | null,
        reason: b.reason,
      })),
    ].sort((a, b) => a.date.localeCompare(b.date));
  }

  async blockDate(userId: string, dto: BlockDateDto) {
    const vendor = await this.vendorsService.findMine(userId);
    const date = dto.date.slice(0, 10);
    if (date < todayJakarta()) throw new ConflictException('Tidak dapat memblokir tanggal yang sudah lewat');

    const booked = await this.deals.exists({
      where: [
        { vendorId: vendor.id, eventDate: date, status: DealStatus.ACCEPTED },
        { vendorId: vendor.id, eventDate: date, status: DealStatus.CONFIRMED },
      ],
    });
    if (booked) throw new ConflictException('Tanggal ini sudah terisi booking');

    try {
      return await this.blocked.save(this.blocked.create({ vendorId: vendor.id, date, reason: dto.reason ?? null }));
    } catch (err) {
      if (isUniqueViolation(err)) throw new ConflictException('Tanggal ini sudah diblokir');
      throw err;
    }
  }

  async unblockDate(userId: string, date: string) {
    const vendor = await this.vendorsService.findMine(userId);
    const result = await this.blocked.delete({ vendorId: vendor.id, date: date.slice(0, 10) });
    if (!result.affected) throw new NotFoundException('Tanggal yang diblokir tidak ditemukan');
  }

  // ---------------------------------------------------------------- helper

  /** Kartu booking: nama pasangan, paket, tanggal, jumlah tamu, dan jumlah chat belum dibaca. */
  private async toCards(deals: Deal[], vendorUserId: string) {
    const unread = new Map<string, number>();
    const conversationIds = [...new Set(deals.map((d) => d.conversationId))];
    if (conversationIds.length) {
      const rows = await this.messages
        .createQueryBuilder('m')
        .select('m.conversationId', 'conversationId')
        .addSelect('COUNT(*)', 'count')
        .where('m.conversationId IN (:...ids)', { ids: conversationIds })
        .andWhere('m.isRead = false')
        .andWhere('m.senderId != :uid', { uid: vendorUserId })
        .groupBy('m.conversationId')
        .getRawMany<{ conversationId: string; count: string }>();
      for (const r of rows) unread.set(r.conversationId, Number(r.count));
    }

    return deals.map((d) => ({
      id: d.id,
      bookingCode: d.bookingCode,
      status: d.status,
      couple: couple(d),
      packageName: d.package?.name ?? null,
      eventDate: d.eventDate,
      guestCount: d.guestCount,
      amount: d.amount,
      conversationId: d.conversationId,
      unreadMessages: unread.get(d.conversationId) ?? 0,
      canRespond: d.status === DealStatus.PENDING,
    }));
  }

  /** Feed "Aktivitas terbaru": pesan belum dibaca per percakapan dan bukti transfer yang menunggu validasi. */
  private async buildActivities(vendorId: string, vendorUserId: string) {
    const unread = await this.messages
      .createQueryBuilder('m')
      .innerJoin('m.conversation', 'c')
      .innerJoinAndSelect('m.sender', 's')
      .where('c.vendorId = :vendorId', { vendorId })
      .andWhere('m.isRead = false')
      .andWhere('m.senderId != :uid', { uid: vendorUserId })
      .andWhere('m.type != :system', { system: MessageType.SYSTEM })
      .orderBy('m.createdAt', 'DESC')
      .take(100)
      .getMany();

    const byConversation = new Map<string, { latest: Message; count: number }>();
    for (const m of unread) {
      const cur = byConversation.get(m.conversationId);
      if (cur) cur.count++;
      else byConversation.set(m.conversationId, { latest: m, count: 1 });
    }

    const proofs = await this.receipts.find({
      where: { deal: { vendorId }, validationStatus: In([ReceiptValidation.PENDING]) },
      relations: { deal: true },
      order: { createdAt: 'DESC' },
      take: 10,
    });

    const items = [
      ...[...byConversation.entries()].map(([conversationId, { latest, count }]) => ({
        type: 'chat' as const,
        title: latest.sender.nickname ?? latest.sender.name,
        body: latest.type === MessageType.IMAGE ? 'Mengirim sebuah gambar' : (latest.content ?? '').slice(0, 100),
        unreadCount: count,
        conversationId,
        dealId: null as string | null,
        receiptId: null as string | null,
        at: latest.createdAt,
      })),
      ...proofs.map((r) => ({
        type: 'payment_proof' as const,
        title: `${couple(r.deal!)} · Bukti transfer diterima`,
        body: 'Perlu pemeriksaan Anda',
        unreadCount: 0,
        conversationId: r.deal!.conversationId as string | null,
        dealId: r.dealId,
        receiptId: r.id,
        at: r.createdAt,
      })),
    ]
      .sort((a, b) => b.at.getTime() - a.at.getTime())
      .slice(0, 10);

    return { items, unreadChats: [...byConversation.values()].reduce((s, v) => s + v.count, 0) };
  }
}