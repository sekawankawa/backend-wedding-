import { IsBoolean } from 'class-validator';

export class SetWoDto {
  @IsBoolean({ message: 'isWo harus berupa boolean' })
  readonly isWo: boolean;
}