import { HttpException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import {
  ConnectedSocket,
  MessageBody,
  OnGatewayConnection,
  SubscribeMessage,
  WebSocketGateway,
  WebSocketServer,
} from '@nestjs/websockets';
import type { Server, Socket } from 'socket.io';
import type { Role } from '../common/enums/index.js';
import type { AuthUser } from '../common/types/auth-user.js';
import { ChatService } from './chat.service.js';
import type { SendMessageDto } from './dto/send-message.dto.js';
import type { Message } from './entities/message.entity.js';

type Ack<T = unknown> = { ok: true; data?: T } | { ok: false; message: string };
const room = (conversationId: string) => `conv:${conversationId}`;
const userRoom = (userId: string) => `user:${userId}`;

/**
 * Koneksi: io('<host>/chat', { auth: { token: '<accessToken>' } })
 *
 * Event masuk  : conversation:join, conversation:leave, message:send, message:read, typing
 * Event keluar : message:new, message:read, conversation:updated, presence:update, typing
 *
 * Status online = user punya minimal satu socket yang sedang berada di ruang percakapan itu.
 */
@WebSocketGateway({ namespace: '/chat', cors: { origin: true, credentials: true } })
export class ChatGateway implements OnGatewayConnection {
  @WebSocketServer() private server!: Server;

  constructor(
    private readonly jwt: JwtService,
    private readonly config: ConfigService,
    private readonly chatService: ChatService,
  ) {}

  async handleConnection(client: Socket) {
    try {
      const token =
        (client.handshake.auth?.token as string | undefined) ??
        client.handshake.headers.authorization?.replace(/^Bearer\s+/i, '');
      if (!token) throw new Error('Token tidak ada');

      const payload = await this.jwt.verifyAsync<{ sub: string; role: Role }>(token, {
        secret: this.config.getOrThrow<string>('JWT_ACCESS_SECRET'),
      });
      client.data.user = { id: payload.sub, role: payload.role } as AuthUser;
      await client.join(userRoom(payload.sub));
    } catch {
      client.emit('error', { message: 'Unauthorized' });
      client.disconnect(true);
      return;
    }

    // "disconnecting" dipakai karena saat "disconnect" daftar room sudah kosong
    client.on('disconnecting', () => {
      const user = client.data.user as AuthUser;
      for (const r of client.rooms) {
        if (r.startsWith('conv:')) client.to(r).emit('presence:update', { userId: user.id, online: false });
      }
    });
  }

  /** Dipanggil ChatController agar pesan yang dikirim lewat REST juga sampai ke socket. */
  emitMessage(message: Message) {
    this.server.to(room(message.conversationId)).emit('message:new', message);
    void this.notifyInbox(message);
  }

  /** Kabari daftar chat semua peserta (badge belum dibaca, pesan terakhir) walau tidak sedang membuka ruangnya. */
  private async notifyInbox(message: Message) {
    try {
      const ids = await this.chatService.participantIds(message.conversationId);
      const payload = {
        conversationId: message.conversationId,
        senderId: message.senderId,
        type: message.type,
        preview: (message.content ?? 'Mengirim gambar').slice(0, 100),
        lastMessageAt: message.createdAt,
      };
      for (const id of ids) {
        this.server.to(userRoom(id)).emit('conversation:updated', payload);
      }
    } catch {
      // gagal mengabari inbox tidak boleh menggagalkan pengiriman pesan
    }
  }

  /** true jika user punya socket aktif di ruang percakapan tertentu. */
  async isOnline(userId: string, conversationId: string) {
    const sockets = await this.server.in(room(conversationId)).fetchSockets();
    return sockets.some((s) => (s.data.user as AuthUser | undefined)?.id === userId);
  }

  @SubscribeMessage('conversation:join')
  join(@ConnectedSocket() client: Socket, @MessageBody() conversationId: string) {
    return this.guard(async () => {
      const user = client.data.user as AuthUser;
      await this.chatService.assertAccess(user, conversationId);
      await client.join(room(conversationId));
      client.to(room(conversationId)).emit('presence:update', { userId: user.id, online: true });

      // daftar user yang sedang online di ruang ini, untuk lampu "Online"
      const sockets = await this.server.in(room(conversationId)).fetchSockets();
      const online = [...new Set(sockets.map((s) => (s.data.user as AuthUser).id))];
      return { online };
    });
  }

  @SubscribeMessage('conversation:leave')
  async leave(@ConnectedSocket() client: Socket, @MessageBody() conversationId: string) {
    await client.leave(room(conversationId));
    client.to(room(conversationId)).emit('presence:update', {
      userId: (client.data.user as AuthUser).id,
      online: false,
    });
    return { ok: true } satisfies Ack;
  }

  @SubscribeMessage('message:send')
  send(@ConnectedSocket() client: Socket, @MessageBody() body: SendMessageDto) {
    return this.guard(async () => {
      const message = await this.chatService.sendMessage(client.data.user as AuthUser, body);
      this.emitMessage(message);
      return message;
    });
  }

  @SubscribeMessage('message:read')
  read(@ConnectedSocket() client: Socket, @MessageBody() conversationId: string) {
    return this.guard(async () => {
      const user = client.data.user as AuthUser;
      await this.chatService.markRead(user, conversationId);
      client.to(room(conversationId)).emit('message:read', { conversationId, readerId: user.id });
    });
  }

  @SubscribeMessage('typing')
  typing(@ConnectedSocket() client: Socket, @MessageBody() conversationId: string) {
    if (client.rooms.has(room(conversationId))) {
      client.to(room(conversationId)).emit('typing', {
        conversationId,
        userId: (client.data.user as AuthUser).id,
      });
    }
  }

  /** Error dari service diubah menjadi ack { ok: false } supaya client tahu alasannya. */
  private async guard<T>(fn: () => Promise<T>): Promise<Ack<T>> {
    try {
      return { ok: true, data: await fn() };
    } catch (err) {
      return { ok: false, message: err instanceof HttpException ? err.message : 'Terjadi kesalahan' };
    }
  }
}