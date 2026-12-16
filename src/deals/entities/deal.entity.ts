import { Column, Entity, Index, JoinColumn, ManyToOne, OneToMany } from 'typeorm';
import type { Relation } from 'typeorm';
import { AppBaseEntity } from '../../common/entities/base.entity.js';
import { DealStatus } from '../../common/enums/index.js';
import { decimalTransformer } from '../../common/transformers/decimal.transformer.js';
import { PlanNeed } from '../../plans/entities/plan-need.entity.js';
import { Vendor } from '../../vendors/entities/vendor.entity.js';
import { Conversation } from '../../chat/entities/conversation.entity.js';
import { Package } from '../../vendors/entities/package.entity.js';
import { ServiceItem } from '../../vendors/entities/service-item.entity.js';
import { Schedule } from '../../scheduler/entities/schedule.entity.js';

@Index('uq_deals_booking_code', ['bookingCode'], { unique: true })
@Index('idx_deals_need_status', ['planNeedId', 'status'])
@Index('idx_deals_vendor_status', ['vendorId', 'status'])
@Entity({ name: 'deals' })
export class Deal extends AppBaseEntity {
  // plan_id sengaja tidak disimpan: dapat ditelusuri lewat planNeed.plan
  @Column({ name: 'plan_need_id', type: 'uuid' })
  planNeedId: string;

  @ManyToOne(() => PlanNeed, (need) => need.deals, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'plan_need_id' })
  planNeed: Relation<PlanNeed>;

  @Column({ name: 'vendor_id', type: 'uuid' })
  vendorId: string;

  @ManyToOne(() => Vendor, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'vendor_id' })
  vendor: Relation<Vendor>;

  @Column({ name: 'conversation_id', type: 'uuid' })
  conversationId: string;

  @ManyToOne(() => Conversation, (c) => c.deals, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'conversation_id' })
  conversation: Relation<Conversation>;

  @Column({ name: 'package_id', type: 'uuid', nullable: true })
  packageId: string | null;

  @ManyToOne(() => Package, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'package_id' })
  package: Relation<Package> | null;

  @Column({ name: 'service_item_id', type: 'uuid', nullable: true })
  serviceItemId: string | null;

  @ManyToOne(() => ServiceItem, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'service_item_id' })
  serviceItem: Relation<ServiceItem> | null;

  /** Nomor booking, mis. WDP-0019. Null untuk deal lama. */
  @Column({ name: 'booking_code', type: 'varchar', length: 20, nullable: true })
  bookingCode: string | null;

  @Column({ name: 'groom_name', type: 'varchar', length: 150, nullable: true })
  groomName: string | null;

  @Column({ name: 'bride_name', type: 'varchar', length: 150, nullable: true })
  brideName: string | null;

  @Column({ name: 'whatsapp', type: 'varchar', length: 20, nullable: true })
  whatsapp: string | null;

  @Column({ name: 'contact_email', type: 'varchar', length: 150, nullable: true })
  contactEmail: string | null;

  @Column({ name: 'guest_count', type: 'int', nullable: true })
  guestCount: number | null;

  @Column({ type: 'varchar', length: 100, nullable: true })
  province: string | null;

  @Column({ type: 'varchar', length: 100, nullable: true })
  city: string | null;

  @Column({ type: 'varchar', length: 100, nullable: true })
  district: string | null;

  @Column({ name: 'address_line', type: 'varchar', length: 255, nullable: true })
  addressLine: string | null;

  @Column({ name: 'address_detail', type: 'varchar', length: 255, nullable: true })
  addressDetail: string | null;

  @Column({ type: 'text', nullable: true })
  notes: string | null;

  /** Alasan vendor menolak tanggal, atau alasan pembatalan otomatis */
  @Column({ name: 'reject_reason', type: 'text', nullable: true })
  rejectReason: string | null;

  // Snapshot nilai kesepakatan, tidak dihitung ulang dari harga katalog
  @Column({ type: 'decimal', precision: 14, scale: 2, transformer: decimalTransformer })
  amount: number;

  @Column({ name: 'event_date', type: 'date' })
  eventDate: string;

  @Column({ type: 'varchar', length: 20, default: DealStatus.PENDING })
  status: DealStatus;

  @Column({ name: 'responded_at', type: 'timestamp', nullable: true })
  respondedAt: Date | null;

  @Column({ name: 'confirm_deadline', type: 'timestamp', nullable: true })
  confirmDeadline: Date | null;

  @Column({ name: 'confirmed_at', type: 'timestamp', nullable: true })
  confirmedAt: Date | null;

  @OneToMany(() => Schedule, (schedule) => schedule.deal)
  schedules: Schedule[];
}