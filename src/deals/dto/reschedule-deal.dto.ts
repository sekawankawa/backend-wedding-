import { IsDateString } from 'class-validator';

export class RescheduleDealDto {
  @IsDateString({}, { message: 'Tanggal acara harus berupa tanggal yang valid' })
  readonly eventDate: string;
}