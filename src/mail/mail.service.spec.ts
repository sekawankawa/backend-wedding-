import { ConfigService } from '@nestjs/config';
import { Test, TestingModule } from '@nestjs/testing';
import { MailService } from './mail.service.js';

describe('MailService', () => {
  let service: MailService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [MailService, { provide: ConfigService, useValue: { get: () => undefined } }],
    })
      .useMocker(() => ({}))
      .compile();
    service = module.get<MailService>(MailService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  it('mengembalikan false jika SMTP belum dikonfigurasi', async () => {
    await expect(service.sendResetPassword('a@test.com', 'Budi', 'token')).resolves.toBe(false);
  });
});