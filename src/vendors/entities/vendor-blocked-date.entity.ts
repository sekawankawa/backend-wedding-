import { Column, CreateDateColumn, Entity, JoinColumn, ManyToOne, PrimaryGeneratedColumn, Unique } from 'typeorm';
import type { Relation } from 'typeorm';
import { Vendor } from './vendor.entity.js';

/** Tanggal yang diblokir vendor sendiri (libur, sudah penuh di luar aplikasi, dst.). */
@Unique('uq_vendor_blocked_date', ['vendorId', 'date'])
@Entity({ name: 'vendor_blocked_dates' })
export class VendorBlockedDate {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'vendor_id', type: 'uuid' })
  vendorId: string;

  @ManyToOne(() => Vendor, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'vendor_id' })
  vendor: Relation<Vendor>;

  @Column({ type: 'date' })
  date: string;

  @Column({ type: 'varchar', length: 150, nullable: true })
  reason: string | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;
}