import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Deal } from '../deals/entities/deal.entity.js';
import { UsersModule } from '../users/users.module.js';
import { Package } from '../vendors/entities/package.entity.js';
import { ServiceCategory } from '../vendors/entities/service-category.entity.js';
import { PlanMember } from './entities/plan-member.entity.js';
import { PlanNeed } from './entities/plan-need.entity.js';
import { WeddingPlan } from './entities/wedding-plan.entity.js';
import { PlanInsightService } from './plan-insight.service.js';
import { PlanMatchService } from './plan-match.service.js';
import { PlansController } from './plans.controller.js';
import { PlansService } from './plans.service.js';
import { ServiceItem } from '../vendors/entities/service-item.entity.js';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      WeddingPlan,
      PlanMember,
      PlanNeed,
      ServiceCategory,
      Deal,
      Package,
      ServiceItem
    ]),
    UsersModule,
  ],
  controllers: [PlansController],
  providers: [PlansService, PlanInsightService, PlanMatchService],
  exports: [PlansService],
})
export class PlansModule {}