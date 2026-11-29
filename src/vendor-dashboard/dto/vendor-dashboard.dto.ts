import { IsDateString, IsIn, IsOptional, IsString, Matches, MaxLength } from 'class-validator';
import { PaginationQueryDto } from '../../common/dto/pagination-query.dto.js';

export class VendorBookingQueryDto extends PaginationQueryDto {
  /** pending = menunggu, active = disetujui/terkonfirmasi dan belum lewat, completed = sudah lewat, closed = ditolak/dibatalkan */
  @IsOptional()
  @IsIn(['all', 'pending', 'active', 'completed', 'closed'], {
    message: 'Status harus berupa all, pending, active, completed, atau closed',
  })
  readonly status: 'all' | 'pending' | 'active' | 'completed' | 'closed' = 'all';
}

export class MonthQueryDto {
  @Matches(/^\d{4}-(0[1-9]|1[0-2])$/, { message: 'Bulan harus berformat YYYY-MM' })
  readonly month: string;
}

export class BlockDateDto {
  @IsDateString({}, { message: 'Tanggal harus berupa tanggal yang valid' })
  readonly date: string;

  @IsOptional()
  @IsString({ message: 'Alasan harus berupa teks' })
  @MaxLength(150, { message: 'Alasan maksimal 150 karakter' })
  readonly reason?: string;
}