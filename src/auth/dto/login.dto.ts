import { Transform } from 'class-transformer';
import { IsOptional, IsString, MaxLength, MinLength } from 'class-validator';

export class LoginDto {
  /** Email atau nama lengkap. Nama lengkap hanya berlaku jika dipakai tepat satu akun. */
  @IsOptional()
  @IsString({ message: 'Email atau nama lengkap harus berupa teks' })
  @MaxLength(150, { message: 'Email atau nama lengkap maksimal 150 karakter' })
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  readonly identifier?: string;

  /** Tetap diterima agar client lama yang mengirim `email` tidak rusak. */
  @IsOptional()
  @IsString({ message: 'Email harus berupa teks' })
  @MaxLength(150, { message: 'Email maksimal 150 karakter' })
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  readonly email?: string;

  @IsString({ message: 'Password harus berupa teks' })
  @MinLength(8, { message: 'Password minimal 8 karakter' })
  readonly password: string;
}