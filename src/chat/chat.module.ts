import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { TypeOrmModule } from '@nestjs/typeorm';
import { NotificationsModule } from '../notifications/notifications.module.js';
import { PlanMember } from '../plans/entities/plan-member.entity.js';
import { PlansModule } from '../plans/plans.module.js';
import { Vendor } from '../vendors/entities/vendor.entity.js';
import { VendorsModule } from '../vendors/vendors.module.js';
import { ChatController } from './chat.controller.js';
import { ChatGateway } from './chat.gateway.js';
import { ChatService } from './chat.service.js';
import { Conversation } from './entities/conversation.entity.js';
import { Message } from './entities/message.entity.js';

@Module({
  imports: [
    TypeOrmModule.forFeature([Conversation, Message, Vendor, PlanMember]),
    JwtModule.register({}),
    PlansModule,
    VendorsModule,
    NotificationsModule,
  ],
  controllers: [ChatController],
  providers: [ChatService, ChatGateway],
  exports: [ChatService],
})
export class ChatModule {}