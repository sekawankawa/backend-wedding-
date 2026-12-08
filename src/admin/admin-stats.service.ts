import { Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';

export interface MonthlyTrend {
  month: string; // YYYY-MM
  newUsers: number;
  newVendors: number;
  vendorsApproved: number;
  deals: number;
  dealsConfirmed: number;
  confirmedValue: number;
  reviews: number;
  averageRating: number | null;
}

@Injectable()
export class AdminStatsService {
  constructor(@InjectDataSource() private readonly dataSource: DataSource) {}

  async trends(months: number): Promise<MonthlyTrend[]> {
    const rows = (await this.dataSource.query(
      `
      WITH months AS (
        SELECT m AS start, m + interval '1 month' AS stop
        FROM generate_series(
          date_trunc('month', localtimestamp) - (($1::int - 1) * interval '1 month'),
          date_trunc('month', localtimestamp),
          interval '1 month'
        ) AS m
      )
      SELECT
        to_char(months.start, 'YYYY-MM') AS month,
        (SELECT COUNT(*) FROM users u
           WHERE u.role = 'user' AND u.deleted_at IS NULL
             AND u.created_at >= months.start AND u.created_at < months.stop) AS new_users,
        (SELECT COUNT(*) FROM vendors v
           WHERE v.deleted_at IS NULL
             AND v.created_at >= months.start AND v.created_at < months.stop) AS new_vendors,
        (SELECT COUNT(*) FROM vendors v
           WHERE v.deleted_at IS NULL AND v.verification_status = 'active'
             AND v.verified_at >= months.start AND v.verified_at < months.stop) AS vendors_approved,
        (SELECT COUNT(*) FROM deals d
           WHERE d.created_at >= months.start AND d.created_at < months.stop) AS deals,
        (SELECT COUNT(*) FROM deals d
           WHERE d.status = 'confirmed'
             AND d.confirmed_at >= months.start AND d.confirmed_at < months.stop) AS deals_confirmed,
        (SELECT COALESCE(SUM(d.amount), 0) FROM deals d
           WHERE d.status = 'confirmed'
             AND d.confirmed_at >= months.start AND d.confirmed_at < months.stop) AS confirmed_value,
        (SELECT COUNT(*) FROM reviews r
           WHERE r.created_at >= months.start AND r.created_at < months.stop) AS reviews,
        (SELECT AVG(r.rating) FROM reviews r
           WHERE r.created_at >= months.start AND r.created_at < months.stop) AS average_rating
      FROM months
      ORDER BY months.start ASC
      `,
      [months],
    )) as Record<string, string | null>[];

    return rows.map((r) => ({
      month: r.month as string,
      newUsers: Number(r.new_users),
      newVendors: Number(r.new_vendors),
      vendorsApproved: Number(r.vendors_approved),
      deals: Number(r.deals),
      dealsConfirmed: Number(r.deals_confirmed),
      confirmedValue: Number(r.confirmed_value),
      reviews: Number(r.reviews),
      averageRating: r.average_rating === null ? null : Math.round(Number(r.average_rating) * 100) / 100,
    }));
  }
}