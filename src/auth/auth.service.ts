import { createHash, randomBytes, randomUUID, timingSafeEqual } from 'node:crypto';
import { BadRequestException, ConflictException, ForbiddenException, Injectable, Logger, ServiceUnavailableException, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import type { JwtSignOptions } from '@nestjs/jwt';
import { OAuth2Client, type TokenPayload } from 'google-auth-library';
import { Role } from '../common/enums/index.js';
import type { JwtPayload } from '../common/types/auth-user.js';
import { comparePassword, hashPassword } from '../common/utils/password.js';
import { MailService } from '../mail/mail.service.js';
import type { User } from '../users/entities/user.entity.js';
import { UsersService } from '../users/users.service.js';
import type { ForgetPasswordDto } from './dto/forget-password.dto.js';
import type { GoogleAuthDto } from './dto/google-auth.dto.js';
import type { LoginDto } from './dto/login.dto.js';
import type { RegisterDto } from './dto/register.dto.js';
import type { ResetPasswordDto } from './dto/reset-password.dto.js';

export interface AuthResult {
  user: { id: string; name: string; email: string; role: Role };
  accessToken: string;
  refreshToken: string;
}

// Hash palsu agar waktu respons login tetap mirip walau email tidak ada
// (mencegah penyerang menebak email mana yang terdaftar dari lama responsnya).
const DUMMY_HASH = '$2b$10$ynxD5s6myAXJtuUAG6wDpOhtFE3leSwLYQ4QDwcHHXLglA9OhtnDe';

/** Refresh token disimpan sebagai SHA-256 (bukan bcrypt, karena bcrypt hanya membaca 72 byte pertama). */
const sha256 = (value: string) => createHash('sha256').update(value).digest('hex');

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);
  private readonly googleClient: OAuth2Client;
  private readonly googleClientId: string;

  constructor(
    private readonly usersService: UsersService,
    private readonly jwt: JwtService,
    private readonly config: ConfigService,
    private readonly mail: MailService,
  ) {
    this.googleClientId = this.config.get<string>('GOOGLE_CLIENT_ID', '');
    this.googleClient = new OAuth2Client(this.googleClientId || undefined);
  }

  async googleLogin(dto: GoogleAuthDto): Promise<AuthResult> {
    if (!this.googleClientId) {
      throw new ServiceUnavailableException('Google Sign-In belum dikonfigurasi di server');
    }
    let payload: TokenPayload | undefined;
    try {
      const ticket = await this.googleClient.verifyIdToken({
        idToken: dto.idToken,
        audience: this.googleClientId,
      });
      payload = ticket.getPayload();
    } catch {
      throw new UnauthorizedException('Token Google tidak valid');
    }

    if (!payload?.email || !payload.email_verified) {
      throw new UnauthorizedException('Akun Google tidak valid atau email belum terverifikasi');
    }

    const email = payload.email.trim().toLowerCase();
    let user = await this.usersService.findByEmail(email);

    if (!user) {
      try {
        user = await this.usersService.create({
          name: payload.name ?? email.split('@')[0],
          email,
          // Hash acak agar akun OAuth tidak memiliki password kosong yang bisa ditebak
          passwordHash: await hashPassword(randomBytes(32).toString('hex')),
          role: Role.USER,
          termsAcceptedAt: new Date(),
        });
      } catch (error) {
        if (!(error instanceof ConflictException)) throw error;
        user = await this.usersService.findByEmail(email);
        if (!user) throw error;
      }
    }

    if (!user.isActive) {
      throw new ForbiddenException('Akun dinonaktifkan');
    }

    return this.issueTokens(user);
  }

  async register(dto: RegisterDto): Promise<AuthResult> {
    if (dto.password !== dto.confirmPassword) {
      throw new BadRequestException('Konfirmasi password tidak sama dengan password');
    }
    const user = await this.usersService.create({
      name: dto.name,
      email: dto.email,
      passwordHash: await hashPassword(dto.password),
      role: Role.USER, // register publik selalu role user; vendor lewat /vendors/register
      termsAcceptedAt: new Date(),
    });
    return this.issueTokens(user);
  }

  async login(dto: LoginDto): Promise<AuthResult> {
    const identifier = (dto.identifier ?? dto.email)?.trim();
    if (!identifier) throw new BadRequestException('Email atau nama lengkap tidak boleh kosong');

    const { user, ambiguous } = await this.usersService.findForLogin(identifier);
    const valid = await comparePassword(dto.password, user?.passwordHash ?? DUMMY_HASH);
    if (ambiguous) {
      throw new UnauthorizedException('Nama lengkap dipakai lebih dari satu akun. Silakan masuk dengan email');
    }
    if (!user || !valid) throw new UnauthorizedException('Email atau password salah');
    if (!user.isActive) throw new ForbiddenException('Akun dinonaktifkan');
    return this.issueTokens(user);
  }

  /** Selalu membalas sama, supaya tidak bisa dipakai untuk menebak email yang terdaftar. */
  async forgotPassword(dto: ForgetPasswordDto) {
    const user = await this.usersService.findByEmail(dto.email);
    if (user?.isActive) {
      const token = randomBytes(32).toString('hex');
      await this.usersService.setPasswordReset(user.id, sha256(token), new Date(Date.now() + 30 * 60 * 1000));
      try {
        const sent = await this.mail.sendResetPassword(user.email, user.name, token);
        if (!sent && this.config.get<string>('NODE_ENV') !== 'production') {
          this.logger.log(`SMTP belum diatur. Token reset untuk ${user.email}: ${token}`);
        }
      } catch (err) {
        // kegagalan email tidak boleh membocorkan apakah email terdaftar
        this.logger.error(`Gagal mengirim email reset: ${(err as Error).message}`);
      }
    }
    return { message: 'Jika email terdaftar, instruksi reset password telah dikirim' };
  }

  async resetPassword(dto: ResetPasswordDto) {
    if (dto.newPassword !== dto.confirmPassword) {
      throw new BadRequestException('Konfirmasi password tidak sama dengan password baru');
    }
    const user = await this.usersService.findByResetHash(sha256(dto.token));
    if (!user?.passwordResetExpiresAt || user.passwordResetExpiresAt < new Date()) {
      throw new BadRequestException('Token tidak valid atau sudah kedaluwarsa');
    }
    await this.usersService.applyPasswordReset(user.id, await hashPassword(dto.newPassword));
    return { message: 'Password berhasil diubah. Silakan login kembali' };
  }

  async refresh(refreshToken: string): Promise<AuthResult> {
    let payload: JwtPayload;
    try {
      payload = await this.jwt.verifyAsync<JwtPayload>(refreshToken, {
        secret: this.config.getOrThrow<string>('JWT_REFRESH_SECRET'),
      });
    } catch {
      throw new UnauthorizedException('Refresh token tidak valid atau kedaluwarsa');
    }

    const user = await this.usersService.findByIdWithRefreshHash(payload.sub);
    if (!user || !user.isActive || !user.refreshTokenHash) {
      throw new UnauthorizedException('Sesi tidak valid, silakan login ulang');
    }

    const a = Buffer.from(user.refreshTokenHash);
    const b = Buffer.from(sha256(refreshToken));
    if (a.length !== b.length || !timingSafeEqual(a, b)) {
      // Token bertanda tangan valid tapi bukan yang terbaru: kemungkinan token lama dipakai ulang.
      await this.usersService.setRefreshTokenHash(user.id, null);
      throw new UnauthorizedException('Sesi tidak valid, silakan login ulang');
    }
    return this.issueTokens(user);
  }

  async logout(userId: string) {
    await this.usersService.setRefreshTokenHash(userId, null);
  }

  /** Membuat access + refresh token baru dan menyimpan hash refresh token (rotasi). */
  async issueTokens(user: Pick<User, 'id' | 'name' | 'email' | 'role'>): Promise<AuthResult> {
    const payload: JwtPayload = { sub: user.id, email: user.email, role: user.role };

    const [accessToken, refreshToken] = await Promise.all([
      this.jwt.signAsync(payload, {
        secret: this.config.getOrThrow<string>('JWT_ACCESS_SECRET'),
        expiresIn: this.config.get<string>('JWT_ACCESS_EXPIRES_IN', this.config.get<string>('JWT_ACCESS_EXPIRES', '15m')) as JwtSignOptions['expiresIn'],
      }),
      this.jwt.signAsync(
        { ...payload, jti: randomUUID() }, // jti membuat setiap refresh token unik
        {
          secret: this.config.getOrThrow<string>('JWT_REFRESH_SECRET'),
          expiresIn: this.config.get<string>('JWT_REFRESH_EXPIRES_IN', this.config.get<string>('JWT_REFRESH_EXPIRES', '7d')) as JwtSignOptions['expiresIn'],
        },
      ),
    ]);

    await this.usersService.setRefreshTokenHash(user.id, sha256(refreshToken));
    return {
      user: { id: user.id, name: user.name, email: user.email, role: user.role },
      accessToken,
      refreshToken,
    };
  }
}