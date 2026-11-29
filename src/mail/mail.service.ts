import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import nodemailer, { type Transporter } from 'nodemailer';

@Injectable()
export class MailService {
  private readonly logger = new Logger(MailService.name);
  private readonly transporter: Transporter | null;
  private readonly from: string;

  constructor(private readonly config: ConfigService) {
    const host = config.get<string>('SMTP_HOST');
    const port = Number(config.get('SMTP_PORT') ?? 587);
    const user = config.get<string>('SMTP_USER');
    this.from = config.get<string>('MAIL_FROM') ?? 'Wedding+ <no-reply@weddingplus.app>';
    this.transporter = host
      ? nodemailer.createTransport({
          host,
          port,
          secure: port === 465,
          auth: user ? { user, pass: config.get<string>('SMTP_PASS') } : undefined,
        })
      : null;
  }

  /** true jika email terkirim, false jika SMTP belum dikonfigurasi. */
  async sendResetPassword(to: string, name: string, token: string): Promise<boolean> {
    if (!this.transporter) return false;
    const base = this.config.get<string>('APP_RESET_URL') ?? 'weddingplus://reset-password';
    const link = `${base}?token=${token}`;
    await this.transporter.sendMail({
      from: this.from,
      to,
      subject: 'Reset password Wedding+',
      text: `Halo ${name},\n\nGunakan tautan berikut untuk mengatur ulang password (berlaku 30 menit):\n${link}\n\nJika bukan kamu yang meminta, abaikan email ini.`,
      html: `<p>Halo ${escapeHtml(name)},</p>
<p>Gunakan tombol berikut untuk mengatur ulang password. Tautan berlaku <b>30 menit</b>.</p>
<p><a href="${link}">Atur ulang password</a></p>
<p>Atau salin kode ini ke aplikasi: <code>${token}</code></p>
<p>Jika bukan kamu yang meminta, abaikan email ini.</p>`,
    });
    this.logger.log(`Email reset password terkirim ke ${to}`);
    return true;
  }
}

const escapeHtml = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);