import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Vendor } from '../vendors/entities/vendor.entity.js';
import { AdminAuditService } from './admin-audit.service.js';

@Injectable()
export class AdminWoService {
  constructor(
    @InjectRepository(Vendor) private readonly vendors: Repository<Vendor>,
    private readonly audit: AdminAuditService,
  ) {}

  async setWo(adminId: string, vendorId: string, isWo: boolean) {
    const vendor = await this.vendors.findOne({ where: { id: vendorId } });
    if (!vendor) throw new NotFoundException('Mitra tidak ditemukan');
    await this.audit.log(adminId, isWo ? 'vendor.mark_wo' : 'vendor.unmark_wo', 'vendor', vendorId, null);
    vendor.isWo = isWo;
    await this.vendors.save(vendor);
    return { id: vendor.id, storeName: vendor.storeName, isWo: vendor.isWo };
  }
}