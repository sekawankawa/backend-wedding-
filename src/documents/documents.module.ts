import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Message } from '../chat/entities/message.entity.js';
import { Deal } from '../deals/entities/deal.entity.js';
import { NotificationsModule } from '../notifications/notifications.module.js';
import { PlanMember } from '../plans/entities/plan-member.entity.js';
import { PlanNeed } from '../plans/entities/plan-need.entity.js';
import { PlansModule } from '../plans/plans.module.js';
import { Vendor } from '../vendors/entities/vendor.entity.js';
import { DocumentsController } from './documents.controller.js';
import { DocumentsService } from './documents.service.js';
import { DocumentScan } from './entities/document-scan.entity.js';
import { DocumentTask } from './entities/document-task.entity.js';
import { Receipt } from './entities/receipt.entity.js';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      DocumentTask,
      DocumentScan,
      Receipt,
      PlanNeed,
      Deal,
      Message,
      Vendor,
      PlanMember,
    ]),
    PlansModule,
    NotificationsModule,
  ],
  controllers: [DocumentsController],
  providers: [DocumentsService],
})
export class DocumentsModule {}