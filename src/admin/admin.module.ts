import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Message } from '../chat/entities/message.entity.js';
import { Deal } from '../deals/entities/deal.entity.js';
import { Receipt } from '../documents/entities/receipt.entity.js';
import { PlanMember } from '../plans/entities/plan-member.entity.js';
import { Review } from '../reviews/entities/review-entity.js';
import { ReviewsModule } from '../reviews/reviews.module.js';
import { UsersModule } from '../users/users.module.js';
import { Vendor } from '../vendors/entities/vendor.entity.js';
import { VendorsModule } from '../vendors/vendors.module.js';
import { AdminAuditService } from './admin-audit.service.js';
import { AdminController } from './admin.controller.js';
import { AdminDealsService } from './admin-deals.service.js';
import { AdminReviewsService } from './admin-reviews.service.js';
import { AdminStatsService } from './admin-stats.service.js';
import { AdminWoService } from './admin-wo.service.js';
import { AdminAuditLog } from './entities/admin-audit-log.entity.js';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      AdminAuditLog,
      Deal,
      Message,
      Receipt,
      PlanMember,
      Review,
      Vendor,
    ]),
    UsersModule,
    VendorsModule,
    ReviewsModule,
  ],
  controllers: [AdminController],
  providers: [
    AdminAuditService,
    AdminDealsService,
    AdminReviewsService,
    AdminStatsService,
    AdminWoService,
  ],
})
export class AdminModule {}