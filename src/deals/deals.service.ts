import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, EntityManager, Not, Repository, SelectQueryBuilder } from 'typeorm';
import { BookingCodeService } from '../bookings/booking-code.service.js';
import { ChatService } from '../chat/chat.service.js';
import { Conversation } from '../chat/entities/conversation.entity.js';
import { Message } from '../chat/entities/message.entity.js';
import {
  DealStatus,
  MessageType,
  NeedStatus,
  NotificationType,
  ReceiptValidation,
  Role,
  ScheduleSource,
  ScheduleType,
} from '../common/enums/index.js';
import type { AuthUser } from '../common/types/auth-user.js';
import { paginate } from '../common/utils/paginate.js';
import { Receipt } from '../documents/entities/receipt.entity.js';
import { NotificationsService } from '../notifications/notifications.service.js';
import { PlanMember } from '../plans/entities/plan-member.entity.js';
import { PlanNeed } from '../plans/entities/plan-need.entity.js';
import { PlansService } from '../plans/plans.service.js';
import { Schedule } from '../scheduler/entities/schedule.entity.js';
import { Package } from '../vendors/entities/package.entity.js';
import { ServiceItem } from '../vendors/entities/service-item.entity.js';
import { VendorBlockedDate } from '../vendors/entities/vendor-blocked-date.entity.js';
import { VendorsService } from '../vendors/vendors.service.js';
import type { CreateDealDto } from './dto/create-deal.dto.js';
import type { QueryDealDto } from './dto/query-deal.dto.js';
import type { RescheduleDealDto } from './dto/reschedule-deal.dto.js';
import type { RespondDealDto } from './dto/respond-deal.dto.js';
import { Deal } from './entities/deal.entity.js';

const CONFIRM_WINDOW_MS = 3 * 24 * 60 * 60 * 1000; // 3 hari untuk mengunggah bukti bayar
const todayJakarta = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Jakarta' });

@Injectable()
export class DealsService {
  constructor(
    @InjectRepository(Deal) private readonly deals: Repository<Deal>,
    @InjectRepository(Conversation) private readonly conversations: Repository<Conversation>,
    @InjectRepository(PlanNeed) private readonly needs: Repository<PlanNeed>,
    @InjectRepository(Package) private readonly packages: Repository<Package>,
    @InjectRepository(ServiceItem) private readonly serviceItems: Repository<ServiceItem>,
    @InjectRepository(Receipt) private readonly receipts: Repository<Receipt>,
    @InjectRepository(VendorBlockedDate) private readonly blocked: Repository<VendorBlockedDate>,
    private readonly plansService: PlansService,
    private readonly vendorsService: VendorsService,
    private readonly chatService: ChatService,
    private readonly notifications: NotificationsService,
    private readonly bookingCode: BookingCodeService,
    private readonly dataSource: DataSource,
  ) {}

  /** "Booking Sekarang" / form booking 3 langkah. Ruang chat dibuat otomatis jika belum ada. */
  async create(userId: string, dto: CreateDealDto) {
    if (dto.packageId && dto.serviceItemId) {
      throw new BadRequestException('Pilih paket atau layanan satuan, tidak boleh keduanya');
    }

    let pkg: Package | null = null;
    let item: ServiceItem | null = null;
    if (dto.packageId) {
      pkg = await this.packages.findOne({ where: { id: dto.packageId, isActive: true } });
      if (!pkg) throw new NotFoundException('Paket tidak ditemukan');
    }
    if (dto.serviceItemId) {
      item = await this.serviceItems.findOne({ where: { id: dto.serviceItemId, isActive: true } });
      if (!item) throw new NotFoundException('Layanan tidak ditemukan');
    }
    const offer = pkg ?? item;

    let conversationId = dto.conversationId;
    if (!conversationId) {
      if (!offer) throw new BadRequestException('Isi conversationId, packageId, atau serviceItemId');
      const n = await this.needs.findOne({ where: { id: dto.planNeedId } });
      if (!n) throw new NotFoundException('Kebutuhan tidak ditemukan');
      await this.plansService.assertMember(userId, n.planId);
      conversationId = (
        await this.chatService.getOrCreate(n.planId, offer.vendorId, pkg?.id ?? null)
      ).id;
    }

    const conversation = await this.conversations.findOne({
      where: { id: conversationId },
      relations: { vendor: true },
    });
    if (!conversation) throw new NotFoundException('Percakapan tidak ditemukan');
    await this.plansService.assertMember(userId, conversation.planId);

    if (offer && offer.vendorId !== conversation.vendorId) {
      throw new BadRequestException('Paket/layanan bukan milik vendor percakapan ini');
    }
    const amount = dto.amount ?? offer?.price;
    if (amount === undefined) throw new BadRequestException('Jumlah wajib diisi jika tidak memilih paket atau layanan');

    // kapasitas paket ("Maksimal 500 tamu")
    if (pkg?.maxGuests && dto.guestCount > pkg.maxGuests) {
      throw new BadRequestException(`Jumlah tamu melebihi kapasitas paket (maksimal ${pkg.maxGuests} tamu)`);
    }
    if (pkg?.minGuests && dto.guestCount < pkg.minGuests) {
      throw new BadRequestException(`Jumlah tamu kurang dari minimum paket (minimal ${pkg.minGuests} tamu)`);
    }
    if (dto.eventDate.slice(0, 10) < todayJakarta()) {
      throw new BadRequestException('Tanggal acara tidak boleh sebelum hari ini');
    }
    await this.assertDateFree(conversation.vendorId, dto.eventDate);

    let need = await this.needs.findOne({ where: { id: dto.planNeedId, planId: conversation.planId } });
    if (!need) throw new BadRequestException('Kebutuhan tidak ditemukan di rencana ini');

    // Layanan satuan harus menempel ke kebutuhan dengan kategori yang sama
    if (item && need.categoryId !== item.categoryId) {
      need = await this.needForCategory(conversation.planId, item.categoryId);
    }
    if (need.status === NeedStatus.DISEPAKATI || need.status === NeedStatus.BUKTI_TERUNGGAH) {
      throw new ConflictException('Kebutuhan ini sudah disepakati dengan vendor');
    }
    if (
      await this.deals.exists({
        where: { planNeedId: need.id, vendorId: conversation.vendorId, status: DealStatus.PENDING },
      })
    ) {
      throw new ConflictException('Sudah ada permintaan yang menunggu respons vendor ini');
    }

    const deal = await this.dataSource.transaction(async (m) => {
      const saved = await m.save(
        m.create(Deal, {
          bookingCode: await this.bookingCode.next(m),
          conversationId: conversation.id,
          planNeedId: need.id,
          vendorId: conversation.vendorId,
          packageId: pkg?.id ?? null,
          serviceItemId: item?.id ?? null,
          amount,
          eventDate: dto.eventDate,
          status: DealStatus.PENDING,
          groomName: dto.groomName,
          brideName: dto.brideName,
          whatsapp: dto.whatsapp,
          contactEmail: dto.contactEmail ?? null,
          guestCount: dto.guestCount,
          province: dto.province,
          city: dto.city,
          district: dto.district,
          addressLine: dto.addressLine,
          addressDetail: dto.addressDetail ?? null,
          notes: dto.notes ?? null,
        }),
      );
      await this.syncNeedStatus(m, need.id);
      return saved;
    });

    await this.notifications.notify(conversation.vendor.userId, {
      type: NotificationType.DEAL,
      title: 'Permintaan booking baru',
      body: `${deal.bookingCode}${pkg ? ` · paket ${pkg.name}` : item ? ` · layanan ${item.name}` : ''} untuk tanggal ${dto.eventDate.slice(0, 10)}`,
      data: { dealId: deal.id, conversationId: conversation.id },
    });
    return this.deals.findOneOrFail({ where: { id: deal.id } });
  }

  async findAll(user: AuthUser, query: QueryDealDto) {
    const qb = this.baseQuery()
      .orderBy('d.createdAt', 'DESC')
      .skip((query.page - 1) * query.limit)
      .take(query.limit);
    await this.scopeToUser(qb, user);
    if (query.status) qb.andWhere('d.status = :status', { status: query.status });
    if (query.planId) qb.andWhere('n.planId = :planId', { planId: query.planId });

    const [rows, total] = await qb.getManyAndCount();
    return paginate(rows, total, query.page, query.limit);
  }

  async findOne(user: AuthUser, id: string) {
    const qb = this.baseQuery().where('d.id = :id', { id });
    await this.scopeToUser(qb, user);
    const deal = await qb.getOne();
    if (!deal) throw new NotFoundException('Kesepakatan tidak ditemukan');
    return deal;
  }

  /** Vendor menyetujui atau menolak tanggal. Alasan wajib jika menolak. */
  async respond(userId: string, id: string, dto: RespondDealDto) {
    const vendor = await this.vendorsService.getActiveVendor(userId);
    const deal = await this.deals.findOne({
      where: { id, vendorId: vendor.id },
      relations: { planNeed: { category: true } },
    });
    if (!deal) throw new NotFoundException('Kesepakatan tidak ditemukan');
    if (deal.status !== DealStatus.PENDING) throw new ConflictException('Kesepakatan ini sudah direspons');

    const accepted = dto.status === DealStatus.ACCEPTED;
    if (!accepted && !dto.reason?.trim()) throw new BadRequestException('Alasan penolakan wajib diisi');
    if (accepted) await this.assertDateFree(vendor.id, deal.eventDate, deal.id);

    await this.dataSource.transaction(async (m) => {
      await m.update(Deal, deal.id, {
        status: dto.status,
        respondedAt: new Date(),
        rejectReason: accepted ? null : dto.reason!.trim(),
        confirmDeadline: accepted ? new Date(Date.now() + CONFIRM_WINDOW_MS) : null,
      });

      if (accepted) {
        // permintaan lain untuk kebutuhan yang sama otomatis dibatalkan
        await m.update(
          Deal,
          { planNeedId: deal.planNeedId, status: DealStatus.PENDING, id: Not(deal.id) },
          { status: DealStatus.CANCELLED, rejectReason: 'Kebutuhan ini disepakati dengan vendor lain' },
        );
        await m.insert(Schedule, {
          planId: deal.planNeed.planId,
          dealId: deal.id,
          title: `${deal.planNeed.category.name} - ${vendor.storeName}`,
          type: ScheduleType.CUSTOM,
          source: ScheduleSource.DEAL,
          startAt: new Date(`${deal.eventDate.slice(0, 10)}T00:00:00`),
          createdById: userId,
        });
      }

      await m.insert(Message, {
        conversationId: deal.conversationId,
        senderId: userId,
        type: MessageType.SYSTEM,
        content: accepted
          ? 'Vendor menyetujui tanggal. Silakan lanjutkan pembayaran'
          : `Vendor menolak tanggal: ${dto.reason!.trim()}`,
      });
      await this.syncNeedStatus(m, deal.planNeedId);
    });

    await this.notifications.notify(await this.memberIds(deal.planNeed.planId), {
      type: NotificationType.DEAL,
      title: accepted ? 'Tanggal disetujui' : 'Tanggal ditolak',
      body: accepted
        ? `${vendor.storeName} menyetujui tanggalmu. Unggah bukti pembayaran maksimal 3 hari lagi.`
        : `${vendor.storeName} menolak tanggal: ${dto.reason!.trim()}`,
      data: { dealId: deal.id },
    });
    return this.deals.findOneOrFail({ where: { id } });
  }

  /** User mengajukan tanggal baru setelah tanggal ditolak: booking kembali ke "menunggu validasi". */
  async reschedule(userId: string, id: string, dto: RescheduleDealDto) {
    const deal = await this.deals.findOne({
      where: { id },
      relations: { planNeed: true, vendor: true },
    });
    if (!deal) throw new NotFoundException('Kesepakatan tidak ditemukan');
    await this.plansService.assertMember(userId, deal.planNeed.planId);
    if (deal.status !== DealStatus.REJECTED) {
      throw new ConflictException('Ganti tanggal hanya bisa dilakukan setelah tanggal ditolak vendor');
    }
    if (dto.eventDate.slice(0, 10) < todayJakarta()) {
      throw new BadRequestException('Tanggal acara tidak boleh sebelum hari ini');
    }
    if (dto.eventDate.slice(0, 10) === deal.eventDate.slice(0, 10)) {
      throw new BadRequestException('Pilih tanggal yang berbeda dari tanggal sebelumnya');
    }
    if (deal.planNeed.status === NeedStatus.DISEPAKATI || deal.planNeed.status === NeedStatus.BUKTI_TERUNGGAH) {
      throw new ConflictException('Kebutuhan ini sudah disepakati dengan vendor lain');
    }
    await this.assertDateFree(deal.vendorId, dto.eventDate);

    await this.dataSource.transaction(async (m) => {
      await m.update(Deal, id, {
        status: DealStatus.PENDING,
        eventDate: dto.eventDate,
        rejectReason: null,
        respondedAt: null,
      });
      await m.insert(Message, {
        conversationId: deal.conversationId,
        senderId: userId,
        type: MessageType.SYSTEM,
        content: `Pengguna mengajukan tanggal baru: ${dto.eventDate.slice(0, 10)}`,
      });
      await this.syncNeedStatus(m, deal.planNeedId);
    });

    await this.notifications.notify(deal.vendor.userId, {
      type: NotificationType.DEAL,
      title: 'Pengajuan tanggal baru',
      body: `${deal.bookingCode ?? 'Booking'} diajukan ulang untuk ${dto.eventDate.slice(0, 10)}`,
      data: { dealId: id },
    });
    return this.deals.findOneOrFail({ where: { id } });
  }

  /** User membatalkan permintaan yang masih menunggu atau yang tanggalnya ditolak. */
  async cancel(userId: string, id: string) {
    const deal = await this.deals.findOne({ where: { id }, relations: { planNeed: true } });
    if (!deal) throw new NotFoundException('Kesepakatan tidak ditemukan');
    await this.plansService.assertMember(userId, deal.planNeed.planId);
    if (deal.status !== DealStatus.PENDING && deal.status !== DealStatus.REJECTED) {
      throw new ConflictException('Hanya permintaan yang menunggu atau ditolak yang dapat dibatalkan');
    }

    await this.dataSource.transaction(async (m) => {
      await m.update(Deal, id, { status: DealStatus.CANCELLED });
      await this.syncNeedStatus(m, deal.planNeedId);
    });
    return this.deals.findOneOrFail({ where: { id } });
  }

  /**
   * Dipanggil cron tiap jam. Booking yang disetujui tapi tidak ada bukti bayar sampai batas waktu
   * dibatalkan otomatis. Booking dengan bukti yang masih menunggu validasi vendor tidak disentuh.
   */
  async cancelExpired(): Promise<number> {
    const expired = await this.deals
      .createQueryBuilder('d')
      .innerJoinAndSelect('d.vendor', 'v')
      .innerJoinAndSelect('d.planNeed', 'n')
      .where('d.status = :s', { s: DealStatus.ACCEPTED })
      .andWhere('d.confirmedAt IS NULL')
      .andWhere('d.confirmDeadline IS NOT NULL AND d.confirmDeadline < :now', { now: new Date() })
      .getMany();

    let count = 0;
    for (const deal of expired) {
      const pending = await this.receipts.exists({
        where: { dealId: deal.id, validationStatus: ReceiptValidation.PENDING },
      });
      if (pending) continue;

      await this.dataSource.transaction(async (m) => {
        await m.update(Deal, deal.id, {
          status: DealStatus.CANCELLED,
          rejectReason: 'Batas waktu pembayaran terlewat',
        });
        await m.delete(Schedule, { dealId: deal.id });
        await m.insert(Message, {
          conversationId: deal.conversationId,
          senderId: deal.vendor.userId,
          type: MessageType.SYSTEM,
          content: 'Booking dibatalkan otomatis karena batas waktu pembayaran terlewat',
        });
        await this.syncNeedStatus(m, deal.planNeedId);
      });

      const members = await this.memberIds(deal.planNeed.planId);
      await this.notifications.notify([...members, deal.vendor.userId], {
        type: NotificationType.DEAL,
        title: 'Booking dibatalkan',
        body: `${deal.bookingCode ?? 'Booking'} dibatalkan karena batas waktu pembayaran terlewat`,
        data: { dealId: deal.id },
      });
      count++;
    }
    return count;
  }

  // ---------------------------------------------------------------- helper

  /** Cari kebutuhan rencana untuk satu kategori; buat kalau belum ada. */
  private async needForCategory(planId: string, categoryId: string): Promise<PlanNeed> {
    const existing = await this.needs.findOne({ where: { planId, categoryId } });
    if (existing) return existing;
    try {
      return await this.needs.save(
        this.needs.create({ planId, categoryId, status: NeedStatus.BELUM_DIPILIH }),
      );
    } catch {
      // dibuat bersamaan oleh request lain (unique plan+kategori) → ambil yang sudah ada
      return this.needs.findOneOrFail({ where: { planId, categoryId } });
    }
  }

  /** Vendor tidak boleh punya dua booking disetujui/terkonfirmasi di tanggal yang sama atau memakai tanggal blokir. */
  async assertDateFree(vendorId: string, eventDate: string, excludeDealId?: string) {
    const qb = this.deals
      .createQueryBuilder('d')
      .where('d.vendorId = :vendorId', { vendorId })
      .andWhere('d.eventDate = :date', { date: eventDate.slice(0, 10) })
      .andWhere('d.status IN (:...s)', { s: [DealStatus.ACCEPTED, DealStatus.CONFIRMED] });
    if (excludeDealId) qb.andWhere('d.id != :ex', { ex: excludeDealId });
    if ((await qb.getCount()) > 0) {
      throw new ConflictException('Vendor sudah memiliki booking pada tanggal tersebut');
    }
    if (await this.blocked.exists({ where: { vendorId, date: eventDate.slice(0, 10) } })) {
      throw new ConflictException('Vendor tidak menerima booking pada tanggal tersebut');
    }
  }

  private async memberIds(planId: string) {
    const members = await this.dataSource.manager.find(PlanMember, { where: { planId } });
    return members.map((m) => m.userId);
  }

  private baseQuery() {
    return this.deals
      .createQueryBuilder('d')
      .innerJoinAndSelect('d.vendor', 'v')
      .innerJoinAndSelect('d.planNeed', 'n')
      .innerJoinAndSelect('n.category', 'c');
  }

  /** Vendor hanya melihat deal miliknya, user hanya melihat deal dari rencana yang ia ikuti. */
  private async scopeToUser(qb: SelectQueryBuilder<Deal>, user: AuthUser) {
    if (user.role === Role.VENDOR) {
      const vendor = await this.vendorsService.findMine(user.id);
      qb.andWhere('d.vendorId = :vendorId', { vendorId: vendor.id });
    } else {
      qb.innerJoin('n.plan', 'p').innerJoin('p.members', 'me', 'me.userId = :userId', { userId: user.id });
    }
  }

  /** accepted / confirmed -> disepakati, pending -> negosiasi, sisanya belum dipilih. */
  private async syncNeedStatus(m: EntityManager, needId: string) {
    const need = await m.findOneOrFail(PlanNeed, { where: { id: needId } });
    if (need.status === NeedStatus.BUKTI_TERUNGGAH) return;

    const accepted = await m.exists(Deal, {
      where: [
        { planNeedId: needId, status: DealStatus.ACCEPTED },
        { planNeedId: needId, status: DealStatus.CONFIRMED },
      ],
    });
    const pending = await m.exists(Deal, { where: { planNeedId: needId, status: DealStatus.PENDING } });
    need.status = accepted
      ? NeedStatus.DISEPAKATI
      : pending
        ? NeedStatus.NEGOSIASI
        : NeedStatus.BELUM_DIPILIH;
    await m.save(need);
  }
}