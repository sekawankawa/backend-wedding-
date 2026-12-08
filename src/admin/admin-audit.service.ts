import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { paginate } from '../common/utils/paginate.js';
import type { QueryAuditDto } from './dto/admin.dto.js';
import { AdminAuditLog } from './entities/admin-audit-log.entity.js';

@Injectable()
export class AdminAuditService {
  constructor(@InjectRepository(AdminAuditLog) private readonly logs: Repository<AdminAuditLog>) {}

  /**
   * Dicatat SEBELUM data dikembalikan. Jika pencatatan gagal, aksesnya ikut gagal (fail closed),
   * jadi tidak ada akses ke data sensitif yang tidak tercatat.
   */
  async log(
    adminId: string,
    action: string,
    targetType: string,
    targetId: string | null,
    meta: Record<string, unknown> | null = null,
  ) {
    await this.logs.save(this.logs.create({ adminId, action, targetType, targetId, meta }));
  }

  async list(query: QueryAuditDto) {
    const qb = this.logs
      .createQueryBuilder('l')
      .innerJoin('l.admin', 'a')
      .addSelect(['a.id', 'a.name', 'a.email'])
      .orderBy('l.createdAt', 'DESC')
      .skip((query.page - 1) * query.limit)
      .take(query.limit);
    if (query.action) qb.andWhere('l.action = :action', { action: query.action });
    if (query.adminId) qb.andWhere('l.adminId = :adminId', { adminId: query.adminId });

    const [rows, total] = await qb.getManyAndCount();
    return paginate(
      rows.map((l) => ({
        id: l.id,
        action: l.action,
        targetType: l.targetType,
        targetId: l.targetId,
        meta: l.meta,
        createdAt: l.createdAt,
        admin: { id: l.admin.id, name: l.admin.name, email: l.admin.email },
      })),
      total,
      query.page,
      query.limit,
    );
  }
}