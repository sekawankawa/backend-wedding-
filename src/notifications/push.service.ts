import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { cert, getApps, initializeApp } from 'firebase-admin/app';
import { getMessaging, type Messaging } from 'firebase-admin/messaging';
import { readFile } from 'node:fs/promises';
import { In, Repository } from 'typeorm';
import { DeviceToken } from '../users/entities/device-token.entity.js';

export interface PushPayload {
  title: string;
  body?: string;
  /** Tujuan saat notifikasi diketuk. Nilai FCM data wajib string. */
  data?: Record<string, string>;
}

/** Pengiriman push FCM. Jika FIREBASE_SERVICE_ACCOUNT_PATH kosong, push dinonaktifkan dan server tetap jalan. */
@Injectable()
export class PushService implements OnModuleInit {
  private readonly logger = new Logger(PushService.name);
  private messaging: Messaging | null = null;

  constructor(
    @InjectRepository(DeviceToken) private readonly tokens: Repository<DeviceToken>,
    private readonly config: ConfigService,
  ) {}

  async onModuleInit() {
    const path = this.config.get<string>('FIREBASE_SERVICE_ACCOUNT_PATH');
    if (!path) {
      this.logger.warn('FIREBASE_SERVICE_ACCOUNT_PATH kosong: push notification dinonaktifkan');
      return;
    }
    try {
      const account = JSON.parse(await readFile(path, 'utf8')) as Record<string, string>;
      const app = getApps()[0] ?? initializeApp({ credential: cert(account) });
      this.messaging = getMessaging(app);
      this.logger.log('Push notification (FCM) aktif');
    } catch (err) {
      this.logger.error(`Gagal memuat service account Firebase: ${(err as Error).message}`);
    }
  }

  get enabled() {
    return this.messaging !== null;
  }

  async send(userIds: string[], payload: PushPayload) {
    if (!this.messaging || !userIds.length) return;
    const rows = await this.tokens.find({ where: { userId: In(userIds) } });
    if (!rows.length) return;

    // FCM membatasi 500 token per permintaan
    for (let i = 0; i < rows.length; i += 500) {
      const chunk = rows.slice(i, i + 500);
      const res = await this.messaging.sendEachForMulticast({
        tokens: chunk.map((r) => r.fcmToken),
        notification: { title: payload.title, body: payload.body },
        data: payload.data,
        android: { priority: 'high' },
      });

      // buang token yang sudah tidak berlaku (aplikasi dihapus atau token diganti)
      const dead = res.responses
        .map((r, idx) =>
          r.error?.code === 'messaging/registration-token-not-registered' ||
          r.error?.code === 'messaging/invalid-registration-token'
            ? chunk[idx].id
            : null,
        )
        .filter((id): id is string => id !== null);
      if (dead.length) await this.tokens.delete(dead);
    }
  }
}