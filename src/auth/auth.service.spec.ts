import { BadRequestException, ConflictException, ForbiddenException, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtModule } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import { Role } from '../common/enums/index.js';
import { hashPassword } from '../common/utils/password.js';
import { MailService } from '../mail/mail.service.js';
import { UsersService } from '../users/users.service.js';
import { AuthService } from './auth.service.js';

const googleClient = vi.hoisted(() => ({
  verifyIdToken: vi.fn(),
}));

vi.mock('google-auth-library', () => ({
  OAuth2Client: class {
    verifyIdToken(...args: unknown[]) {
      return googleClient.verifyIdToken(...args);
    }
  },
}));

const ENV: Record<string, string> = {
  JWT_ACCESS_SECRET: 'a'.repeat(40),
  JWT_REFRESH_SECRET: 'b'.repeat(40),
  GOOGLE_CLIENT_ID: 'web-client-id-for-test',
};

describe('AuthService', () => {
  let service: AuthService;
  const users = {
    create: vi.fn(),
    findByEmail: vi.fn(),
    findForLogin: vi.fn(),
    findByIdWithRefreshHash: vi.fn(),
    setRefreshTokenHash: vi.fn(),
  };

  beforeEach(async () => {
    vi.resetAllMocks();
    const module = await Test.createTestingModule({
      imports: [JwtModule.register({})],
      providers: [
        AuthService,
        { provide: UsersService, useValue: users },
        { provide: MailService, useValue: { sendResetPassword: vi.fn() } },
        {
          provide: ConfigService,
          useValue: {
            get: (key: string, fallback?: string) => ENV[key] ?? fallback,
            getOrThrow: (key: string) => ENV[key],
          },
        },
      ],
    }).compile();
    service = module.get(AuthService);
  });

  const baseUser = { id: 'u1', name: 'Budi', email: 'budi@test.com', role: Role.USER, isActive: true };

  describe('googleLogin', () => {
    it('memverifikasi token dengan audience Web Client dan login ke akun yang sudah ada', async () => {
      googleClient.verifyIdToken.mockResolvedValue({
        getPayload: () => ({
          email: 'Budi@Test.com',
          email_verified: true,
          name: 'Budi',
        }),
      });
      users.findByEmail.mockResolvedValue(baseUser);

      const result = await service.googleLogin({ idToken: 'google-id-token' });

      expect(googleClient.verifyIdToken).toHaveBeenCalledWith({
        idToken: 'google-id-token',
        audience: 'web-client-id-for-test',
      });
      expect(users.findByEmail).toHaveBeenCalledWith('budi@test.com');
      expect(users.create).not.toHaveBeenCalled();
      expect(result.user).toEqual({
        id: 'u1',
        name: 'Budi',
        email: 'budi@test.com',
        role: Role.USER,
      });
      expect(result.accessToken).toBeTruthy();
      expect(result.refreshToken).toBeTruthy();
    });

    it('membuat akun user terverifikasi ketika belum ada', async () => {
      googleClient.verifyIdToken.mockResolvedValue({
        getPayload: () => ({
          email: 'newuser@test.com',
          email_verified: true,
          name: 'New User',
        }),
      });
      users.findByEmail.mockResolvedValue(null);
      users.create.mockImplementation(async (input) => ({ ...baseUser, ...input, id: 'u2' }));

      const result = await service.googleLogin({ idToken: 'google-id-token' });
      const [createInput] = users.create.mock.calls[0];

      expect(createInput).toMatchObject({
        name: 'New User',
        email: 'newuser@test.com',
        role: Role.USER,
        termsAcceptedAt: expect.any(Date),
      });
      expect(createInput.passwordHash).toMatch(/^\$2[aby]\$/);
      expect(result.user.id).toBe('u2');
    });

    it('menggunakan akun yang dibuat request serentak, bukan membuat akun duplikat', async () => {
      googleClient.verifyIdToken.mockResolvedValue({
        getPayload: () => ({
          email: 'budi@test.com',
          email_verified: true,
          name: 'Budi',
        }),
      });
      users.findByEmail.mockResolvedValueOnce(null).mockResolvedValueOnce(baseUser);
      users.create.mockRejectedValue(new ConflictException('Email sudah terdaftar'));

      const result = await service.googleLogin({ idToken: 'google-id-token' });

      expect(users.create).toHaveBeenCalledOnce();
      expect(users.findByEmail).toHaveBeenCalledTimes(2);
      expect(result.user.id).toBe('u1');
    });

    it('menolak email Google yang belum diverifikasi', async () => {
      googleClient.verifyIdToken.mockResolvedValue({
        getPayload: () => ({
          email: 'budi@test.com',
          email_verified: false,
        }),
      });

      await expect(service.googleLogin({ idToken: 'google-id-token' })).rejects.toThrow(
        new UnauthorizedException('Akun Google tidak valid atau email belum terverifikasi'),
      );
      expect(users.create).not.toHaveBeenCalled();
    });

    it('menolak token Google yang gagal diverifikasi', async () => {
      googleClient.verifyIdToken.mockRejectedValue(new Error('invalid token'));

      await expect(service.googleLogin({ idToken: 'invalid-token' })).rejects.toThrow(
        new UnauthorizedException('Token Google tidak valid'),
      );
    });
  });

  it('register selalu membuat role user dan menyimpan password sebagai hash', async () => {
    users.create.mockImplementation(async (input) => ({ ...baseUser, ...input, id: 'u1' }));
    const result = await service.register({
      name: 'Budi',
      email: 'budi@test.com',
      password: 'Passw0rd1',
      confirmPassword: 'Passw0rd1',
      acceptTerms: true,
    });

    const input = users.create.mock.calls[0][0];
    expect(input.role).toBe(Role.USER);
    expect(input.passwordHash).not.toBe('Passw0rd1');
    expect(input.passwordHash).toMatch(/^\$2[aby]\$/);
    expect(result.accessToken).toBeTruthy();
    expect(result.refreshToken).toBeTruthy();
  });

  it('login menolak password salah dan email tidak terdaftar dengan pesan yang sama', async () => {
    users.findForLogin.mockResolvedValueOnce({
      user: { ...baseUser, passwordHash: await hashPassword('Benar123') },
      ambiguous: false,
    });
    await expect(service.login({ email: 'budi@test.com', password: 'Salah123' })).rejects.toThrow(
      new UnauthorizedException('Email atau password salah'),
    );

    users.findForLogin.mockResolvedValueOnce({ user: null, ambiguous: false });
    await expect(service.login({ email: 'tidakada@test.com', password: 'Apapun123' })).rejects.toThrow(
      new UnauthorizedException('Email atau password salah'),
    );
  });

  it('login menolak akun nonaktif', async () => {
    users.findForLogin.mockResolvedValue({
      user: { ...baseUser, isActive: false, passwordHash: await hashPassword('Benar123') },
      ambiguous: false,
    });
    await expect(service.login({ email: 'budi@test.com', password: 'Benar123' })).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('login berhasil mengembalikan token dan menyimpan hash refresh token', async () => {
    users.findForLogin.mockResolvedValue({
      user: { ...baseUser, passwordHash: await hashPassword('Benar123') },
      ambiguous: false,
    });
    const result = await service.login({ email: 'budi@test.com', password: 'Benar123' });
    expect(result.user).toEqual({ id: 'u1', name: 'Budi', email: 'budi@test.com', role: Role.USER });
    const [, storedHash] = users.setRefreshTokenHash.mock.calls[0];
    expect(storedHash).toMatch(/^[0-9a-f]{64}$/); // SHA-256, bukan token mentah
    expect(storedHash).not.toBe(result.refreshToken);
  });

  it('login menerima nama lengkap lewat identifier dan meneruskannya apa adanya', async () => {
    users.findForLogin.mockResolvedValue({
      user: { ...baseUser, passwordHash: await hashPassword('Benar123') },
      ambiguous: false,
    });
    const result = await service.login({ identifier: 'Budi', password: 'Benar123' });
    expect(users.findForLogin).toHaveBeenCalledWith('Budi');
    expect(result.accessToken).toBeTruthy();
  });

  it('login dengan nama lengkap yang dipakai banyak akun menyuruh memakai email', async () => {
    users.findForLogin.mockResolvedValue({ user: null, ambiguous: true });
    await expect(service.login({ identifier: 'Budi', password: 'Benar123' })).rejects.toThrow(
      new UnauthorizedException('Nama lengkap dipakai lebih dari satu akun. Silakan masuk dengan email'),
    );
  });

  it('login menolak jika email maupun nama kosong', async () => {
    await expect(service.login({ password: 'Benar123' })).rejects.toBeInstanceOf(BadRequestException);
  });

  describe('refresh', () => {
    it('menerbitkan token baru jika refresh token adalah yang terakhir disimpan', async () => {
      users.create.mockResolvedValue(baseUser);
      const first = await service.issueTokens(baseUser);
      const storedHash = users.setRefreshTokenHash.mock.calls[0][1];
      users.findByIdWithRefreshHash.mockResolvedValue({ ...baseUser, refreshTokenHash: storedHash });

      const next = await service.refresh(first.refreshToken);
      expect(next.refreshToken).not.toBe(first.refreshToken); // jti membuat token selalu unik
    });

    it('mencabut sesi jika yang dipakai bukan refresh token terbaru', async () => {
      const old = await service.issueTokens(baseUser);
      users.findByIdWithRefreshHash.mockResolvedValue({ ...baseUser, refreshTokenHash: 'f'.repeat(64) });

      await expect(service.refresh(old.refreshToken)).rejects.toBeInstanceOf(UnauthorizedException);
      expect(users.setRefreshTokenHash).toHaveBeenLastCalledWith('u1', null);
    });

    it('menolak token sampah dan access token (secret berbeda)', async () => {
      await expect(service.refresh('bukan-jwt')).rejects.toBeInstanceOf(UnauthorizedException);
      const { accessToken } = await service.issueTokens(baseUser);
      await expect(service.refresh(accessToken)).rejects.toBeInstanceOf(UnauthorizedException);
    });

    it('menolak jika user sudah logout (hash kosong)', async () => {
      const tokens = await service.issueTokens(baseUser);
      users.findByIdWithRefreshHash.mockResolvedValue({ ...baseUser, refreshTokenHash: null });
      await expect(service.refresh(tokens.refreshToken)).rejects.toBeInstanceOf(UnauthorizedException);
    });
  });

  it('logout menghapus hash refresh token', async () => {
    await service.logout('u1');
    expect(users.setRefreshTokenHash).toHaveBeenCalledWith('u1', null);
  });
});