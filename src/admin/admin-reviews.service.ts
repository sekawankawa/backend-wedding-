import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { paginate } from '../common/utils/paginate.js';
import { Review } from '../reviews/entities/review-entity.js';
import { ReviewsService } from '../reviews/reviews.service.js';
import { AdminAuditService } from './admin-audit.service.js';
import type { QueryAdminReviewDto } from './dto/admin.dto.js';

/** Moderasi ulasan: admin dapat melihat semua ulasan dan menghapus yang melanggar ketentuan. */
@Injectable()
export class AdminReviewsService {
  constructor(
    @InjectRepository(Review) private readonly reviews: Repository<Review>,
    private readonly reviewsService: ReviewsService,
    private readonly audit: AdminAuditService,
  ) {}

  async list(query: QueryAdminReviewDto) {
    const qb = this.reviews
      .createQueryBuilder('r')
      .innerJoin('r.user', 'u')
      .addSelect(['u.id', 'u.name', 'u.nickname', 'u.email'])
      .innerJoin('r.vendor', 'v')
      .addSelect(['v.id', 'v.storeName'])
      .leftJoin('r.deal', 'd')
      .addSelect(['d.id', 'd.bookingCode'])
      .orderBy('r.createdAt', 'DESC')
      .skip((query.page - 1) * query.limit)
      .take(query.limit);

    if (query.vendorId) qb.andWhere('r.vendorId = :vendorId', { vendorId: query.vendorId });
    if (query.maxRating) qb.andWhere('r.rating <= :maxRating', { maxRating: query.maxRating });
    if (query.search) qb.andWhere('r.comment ILIKE :s', { s: `%${query.search}%` });

    const [rows, total] = await qb.getManyAndCount();
    return paginate(
      rows.map((r) => ({
        id: r.id,
        rating: r.rating,
        comment: r.comment,
        createdAt: r.createdAt,
        bookingCode: r.deal?.bookingCode ?? null,
        reviewer: { id: r.user.id, name: r.user.nickname ?? r.user.name, email: r.user.email },
        vendor: { id: r.vendor.id, storeName: r.vendor.storeName },
      })),
      total,
      query.page,
      query.limit,
    );
  }

  /** Isi ulasan disimpan di audit log sebelum dihapus, sebagai bukti moderasi. */
  async remove(adminId: string, id: string, reason?: string) {
    const review = await this.reviews.findOne({ where: { id } });
    if (!review) throw new NotFoundException('Ulasan tidak ditemukan');

    await this.audit.log(adminId, 'review.delete', 'review', id, {
      vendorId: review.vendorId,
      userId: review.userId,
      rating: review.rating,
      comment: review.comment,
      reason: reason ?? null,
    });
    await this.reviewsService.deleteAsAdmin(review, reason);
  }
}