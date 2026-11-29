import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { DealsService } from './deals.service.js';

@Injectable()
export class DealsCron {
  private readonly logger = new Logger(DealsCron.name);

  constructor(private readonly dealsService: DealsService) {}

  @Cron(CronExpression.EVERY_HOUR)
  async cancelExpired() {
    try {
      const count = await this.dealsService.cancelExpired();
      if (count) this.logger.log(`${count} booking dibatalkan karena batas pembayaran terlewat`);
    } catch (err) {
      this.logger.error(`Gagal membatalkan booking kedaluwarsa: ${(err as Error).message}`);
    }
  }
}