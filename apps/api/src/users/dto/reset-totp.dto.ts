import { IsString, MaxLength, MinLength } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

/** CU-45: el reinicio del segundo factor exige un motivo, que queda en la auditoría. */
export class ResetTotpDto {
  @IsString()
  @MinLength(5, { message: 'Escribe el motivo del reinicio (al menos 5 caracteres).' })
  @MaxLength(300, { message: 'El motivo no puede superar 300 caracteres.' })
  @ApiProperty()
  reason!: string;
}
