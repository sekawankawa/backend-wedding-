import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { BookingsModule } from '../bookings/bookings.module.js';
import { ChatModule } from '../chat/chat.module.js';
import { Conversation } from '../chat/entities/conversation.entity.js';
import { Receipt } from '../documents/entities/receipt.entity.js';
import { NotificationsModule } from '../notifications/notifications.module.js';
import { PlanNeed } from '../plans/entities/plan-need.entity.js';
import { PlansModule } from '../plans/plans.module.js';
import { Package } from '../vendors/entities/package.entity.js';
import { ServiceItem } from '../vendors/entities/service-item.entity.js';
import { VendorBlockedDate } from '../vendors/entities/vendor-blocked-date.entity.js';
import { VendorsModule } from '../vendors/vendors.module.js';
import { DealsController } from './deals.controller.js';
import { DealsService } from './deals.service.js';
import { Deal } from './entities/deal.entity.js';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      Deal,
      Conversation,
      PlanNeed,
      Package,
      ServiceItem,
      Receipt,
      VendorBlockedDate,
    ]),
    PlansModule,
    VendorsModule,
    ChatModule,
    NotificationsModule,
    BookingsModule,
  ],
  controllers: [DealsController],
  providers: [DealsService],
  exports: [DealsService],
})
export class DealsModule {}