// vendor-dashboard/vendor-dashboard.module.ts
import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Message } from '../chat/entities/message.entity.js';
import { Deal } from '../deals/entities/deal.entity.js';
import { Receipt } from '../documents/entities/receipt.entity.js';
import { Review } from '../reviews/entities/review-entity.js';
import { VendorBlockedDate } from '../vendors/entities/vendor-blocked-date.entity.js';
import { VendorsModule } from '../vendors/vendors.module.js';
import { VendorDashboardController } from './vendor-dashboard.controller.js';
import { VendorDashboardService } from './vendor-dashboard.service.js';

@Module({
  imports: [TypeOrmModule.forFeature([Deal, Message, Receipt, Review, VendorBlockedDate]), VendorsModule],
  controllers: [VendorDashboardController],
  providers: [VendorDashboardService],
})
export class VendorDashboardModule {}