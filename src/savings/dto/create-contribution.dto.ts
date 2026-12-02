import { Type } from 'class-transformer';
import { IsDateString, IsNumber, IsOptional, IsString, IsUUID, MaxLength, Min } from 'class-validator';

export class CreateContributionDto {
  @IsUUID('all', { message: 'ID rencana harus berupa UUID yang valid' })
  readonly planId: string;

  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 }, { message: 'Jumlah harus berupa angka' })
  @Min(1, { message: 'Jumlah minimal 1' })
  readonly amount: number;

  /** Kosong = waktu saat ini. Layar "Catat Tabungan" tidak punya input tanggal. */
  @IsOptional()
  @IsDateString({}, { message: 'Waktu pencatatan harus berupa tanggal yang valid' })
  readonly contributedAt?: string;

  @IsOptional()
  @IsString({ message: 'Deskripsi harus berupa teks' })
  @MaxLength(255, { message: 'Deskripsi maksimal 255 karakter' })
  readonly description?: string;
}