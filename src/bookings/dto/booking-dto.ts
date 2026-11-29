import { IsDateString, IsUUID } from 'class-validator';

export class AvailabilityQueryDto {
  @IsUUID('all', { message: 'ID vendor harus berupa UUID yang valid' })
  readonly vendorId: string;

  @IsDateString({}, { message: 'Tanggal harus berupa tanggal yang valid' })
  readonly date: string;
}

export class BookingPlanQueryDto {
  @IsUUID('all', { message: 'ID rencana harus berupa UUID yang valid' })
  readonly planId: string;
}