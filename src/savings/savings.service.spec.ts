import { Test, TestingModule } from '@nestjs/testing';
import { SavingsService } from './savings.service.js';

describe('SavingsService', () => {
  let service: SavingsService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [SavingsService],
    })
      .useMocker(() => ({}))
      .compile();

    service = module.get<SavingsService>(SavingsService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });
});
