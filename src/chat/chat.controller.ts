import {
  BadRequestException,
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../common/decorators/current-user.decorator.js';
import { Roles } from '../common/decorators/roles.decorator.js';
import { Role } from '../common/enums/index.js';
import type { AuthUser } from '../common/types/auth-user.js';
import { imageUpload, publicUrl } from '../common/utils/upload.js';
import { ChatGateway } from './chat.gateway.js';
import { ChatService } from './chat.service.js';
import { CreateConversationDto } from './dto/create-conversation.dto.js';
import { QueryMessagesDto } from './dto/query-messages.dto.js';
import { SendMessageDto } from './dto/send-message.dto.js';

@ApiTags('chat')
@ApiBearerAuth()
@Roles(Role.USER, Role.VENDOR)
@Controller('chat')
export class ChatController {
  constructor(
    private readonly chatService: ChatService,
    private readonly gateway: ChatGateway,
  ) {}

  @Post('conversations')
  @Roles(Role.USER)
  openConversation(@CurrentUser() user: AuthUser, @Body() dto: CreateConversationDto) {
    return this.chatService.openConversation(user.id, dto);
  }

  @Get('conversations')
  findMine(@CurrentUser() user: AuthUser) {
    return this.chatService.findMine(user);
  }

  @Get('conversations/:id')
  getConversation(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.chatService.getConversation(user, id);
  }

  @Get('conversations/:id/messages')
  getMessages(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Query() query: QueryMessagesDto,
  ) {
    return this.chatService.getMessages(user, id, query);
  }

  @Patch('conversations/:id/read')
  @HttpCode(204)
  async markRead(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    await this.chatService.markRead(user, id);
  }

  @Post('messages')
  async sendMessage(@CurrentUser() user: AuthUser, @Body() dto: SendMessageDto) {
    const message = await this.chatService.sendMessage(user, dto);
    this.gateway.emitMessage(message);
    return message;
  }

  /** Tombol lampiran: unggah gambar dulu, lalu kirim pesan type=image dengan attachmentUrl dari sini. */
  @Post('attachments')
  @UseInterceptors(FileInterceptor('file', imageUpload('chat')))
  uploadAttachment(@UploadedFile() file?: Express.Multer.File) {
    if (!file) throw new BadRequestException('File gambar (jpg, png, webp; maks 5 MB) wajib diunggah');
    return { url: publicUrl('chat', file) };
  }
}