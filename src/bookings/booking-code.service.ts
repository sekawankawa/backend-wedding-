// deals/booking-code.service.ts
import { Injectable, OnModuleInit } from '@nestjs/common';
import { DataSource, EntityManager } from 'typeorm';

@Injectable()
export class BookingCodeService implements OnModuleInit {
  constructor(private readonly dataSource: DataSource) {}

  async onModuleInit() {
    await this.dataSource.query('CREATE SEQUENCE IF NOT EXISTS booking_code_seq START 1');
  }

  /** Dipanggil di dalam transaksi pembuatan deal. */
  async next(m: EntityManager): Promise<string> {
    const [row] = (await m.query("SELECT nextval('booking_code_seq') AS n")) as { n: string }[];
    return `WDP-${String(row.n).padStart(4, '0')}`;
  }
}