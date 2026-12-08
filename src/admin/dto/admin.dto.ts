import { Type } from 'class-transformer';
import { IsDateString, IsEnum, IsInt, IsOptional, IsString, IsUUID, Max, MaxLength, Min } from 'class-validator';
import { PaginationQueryDto } from '../../common/dto/pagination-query.dto.js';
import { DealStatus } from '../../common/enums/index.js';

export class QueryAdminDealDto extends PaginationQueryDto {
  @IsOptional()
  @IsEnum(DealStatus, { message: 'Status memiliki nilai yang tidak valid' })
  readonly status?: DealStatus;

  @IsOptional()
  @IsUUID('all', { message: 'ID vendor harus berupa UUID yang valid' })
  readonly vendorId?: string;

  @IsOptional()
  @IsUUID('all', { message: 'ID rencana harus berupa UUID yang valid' })
  readonly planId?: string;

  /** Cari nomor booking, nama toko, atau nama pasangan */
  @IsOptional()
  @IsString({ message: 'Pencarian harus berupa teks' })
  @MaxLength(100, { message: 'Pencarian maksimal 100 karakter' })
  readonly search?: string;

  @IsOptional()
  @IsDateString({}, { message: 'Tanggal awal harus berupa tanggal yang valid' })
  readonly from?: string;

  @IsOptional()
  @IsDateString({}, { message: 'Tanggal akhir harus berupa tanggal yang valid' })
  readonly to?: string;
}

export class QueryAdminMessagesDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'Batas data harus berupa angka bulat' })
  @Min(1, { message: 'Batas data minimal 1' })
  @Max(100, { message: 'Batas data maksimal 100' })
  readonly limit: number = 50;

  /** createdAt pesan tertua yang sudah dimuat, untuk memuat yang lebih lama */
  @IsOptional()
  @IsDateString({}, { message: 'Nilai before harus berupa tanggal yang valid' })
  readonly before?: string;
}

export class QueryAdminReviewDto extends PaginationQueryDto {
  @IsOptional()
  @IsUUID('all', { message: 'ID vendor harus berupa UUID yang valid' })
  readonly vendorId?: string;

  /** Tampilkan ulasan dengan rating sampai nilai ini (mis. 2 untuk ulasan buruk) */
  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'Rating harus berupa angka bulat' })
  @Min(1, { message: 'Rating minimal 1' })
  @Max(5, { message: 'Rating maksimal 5' })
  readonly maxRating?: number;

  @IsOptional()
  @IsString({ message: 'Pencarian harus berupa teks' })
  @MaxLength(100, { message: 'Pencarian maksimal 100 karakter' })
  readonly search?: string;
}

export class DeleteReviewQueryDto {
  /** Alasan moderasi. Dicatat di audit log dan dikirim ke pengulas. */
  @IsOptional()
  @IsString({ message: 'Alasan harus berupa teks' })
  @MaxLength(255, { message: 'Alasan maksimal 255 karakter' })
  readonly reason?: string;
}

export class QueryTrendDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'Jumlah bulan harus berupa angka bulat' })
  @Min(1, { message: 'Jumlah bulan minimal 1' })
  @Max(24, { message: 'Jumlah bulan maksimal 24' })
  readonly months: number = 12;
}

export class QueryAuditDto extends PaginationQueryDto {
  @IsOptional()
  @IsString({ message: 'Aksi harus berupa teks' })
  @MaxLength(50, { message: 'Aksi maksimal 50 karakter' })
  readonly action?: string;

  @IsOptional()
  @IsUUID('all', { message: 'ID admin harus berupa UUID yang valid' })
  readonly adminId?: string;
}