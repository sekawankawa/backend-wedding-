import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Deal } from '../deals/entities/deal.entity.js';
import { Receipt } from '../documents/entities/receipt.entity.js';
import { ReceiptAnalysisService } from '../documents/receipt-analysis.service.js';
import { NotificationsModule } from '../notifications/notifications.module.js';
import { PlansModule } from '../plans/plans.module.js';
import { VendorBlockedDate } from '../vendors/entities/vendor-blocked-date.entity.js';
import { BookingCodeService } from './booking-code.service.js';
import { BookingsController } from './bookings.controller.js';
import { BookingsService } from './bookings.service.js';

@Module({
  imports: [
    TypeOrmModule.forFeature([Deal, Receipt, VendorBlockedDate]),
    PlansModule,
    NotificationsModule,
  ],
  controllers: [BookingsController],
  providers: [BookingsService, BookingCodeService, ReceiptAnalysisService],
  exports: [BookingCodeService],
})
export class BookingsModule {}