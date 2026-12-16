// deals/dto/create-deal.dto.ts (ganti isinya)
import { Type } from 'class-transformer';
import {
  IsDateString, IsEmail, IsInt, IsNotEmpty, IsNumber, IsOptional, IsString, IsUUID, Matches, MaxLength, Min,
} from 'class-validator';

export class CreateDealDto {

  @IsOptional()
  @IsUUID('all', { message: 'ID percakapan harus berupa UUID yang valid' })
  readonly conversationId?: string;

  @IsUUID('all', { message: 'ID kebutuhan rencana harus berupa UUID yang valid' })
  readonly planNeedId: string;

  @IsOptional()
  @IsUUID('all', { message: 'ID paket harus berupa UUID yang valid' })
  readonly packageId?: string;

  @IsOptional()
  @IsUUID('all', { message: 'ID layanan harus berupa UUID yang valid' })
  readonly serviceItemId?: string;

  /** Kosong = memakai harga paket */
  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 }, { message: 'Jumlah harus berupa angka' })
  @Min(0, { message: 'Jumlah minimal 0' })
  readonly amount?: number;

  @IsDateString({}, { message: 'Tanggal acara harus berupa tanggal yang valid' })
  readonly eventDate: string;

  // ---- Form Booking langkah 1: data pasangan
  @IsNotEmpty({ message: 'Nama calon pengantin pria tidak boleh kosong' })
  @IsString({ message: 'Nama calon pengantin pria harus berupa teks' })
  @MaxLength(150, { message: 'Nama calon pengantin pria maksimal 150 karakter' })
  readonly groomName: string;

  @IsNotEmpty({ message: 'Nama calon pengantin wanita tidak boleh kosong' })
  @IsString({ message: 'Nama calon pengantin wanita harus berupa teks' })
  @MaxLength(150, { message: 'Nama calon pengantin wanita maksimal 150 karakter' })
  readonly brideName: string;

  @Matches(/^(\+62|62|0)8\d{7,12}$/, { message: 'Nomor WhatsApp tidak sesuai format Indonesia' })
  readonly whatsapp: string;

  @IsOptional()
  @IsEmail({}, { message: 'Email harus berupa alamat email yang valid' })
  @MaxLength(150, { message: 'Email maksimal 150 karakter' })
  readonly contactEmail?: string;

  @Type(() => Number)
  @IsInt({ message: 'Jumlah tamu harus berupa angka bulat' })
  @Min(1, { message: 'Jumlah tamu minimal 1' })
  readonly guestCount: number;

  // ---- langkah 2: alamat acara
  @IsNotEmpty({ message: 'Provinsi tidak boleh kosong' })
  @IsString({ message: 'Provinsi harus berupa teks' })
  @MaxLength(100, { message: 'Provinsi maksimal 100 karakter' })
  readonly province: string;

  @IsNotEmpty({ message: 'Kota/Kabupaten tidak boleh kosong' })
  @IsString({ message: 'Kota/Kabupaten harus berupa teks' })
  @MaxLength(100, { message: 'Kota/Kabupaten maksimal 100 karakter' })
  readonly city: string;

  @IsNotEmpty({ message: 'Kecamatan tidak boleh kosong' })
  @IsString({ message: 'Kecamatan harus berupa teks' })
  @MaxLength(100, { message: 'Kecamatan maksimal 100 karakter' })
  readonly district: string;

  @IsNotEmpty({ message: 'Alamat lengkap tidak boleh kosong' })
  @IsString({ message: 'Alamat lengkap harus berupa teks' })
  @MaxLength(255, { message: 'Alamat lengkap maksimal 255 karakter' })
  readonly addressLine: string;

  @IsOptional()
  @IsString({ message: 'Detail alamat harus berupa teks' })
  @MaxLength(255, { message: 'Detail alamat maksimal 255 karakter' })
  readonly addressDetail?: string;

  // ---- langkah 3: catatan
  @IsOptional()
  @IsString({ message: 'Catatan harus berupa teks' })
  @MaxLength(1000, { message: 'Catatan maksimal 1000 karakter' })
  readonly notes?: string;
}