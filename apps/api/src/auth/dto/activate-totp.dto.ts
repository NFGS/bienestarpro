import { IsString, Matches } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class ActivateTotpDto {
  @IsString()
  @Matches(/^\d{6}$/)
  @ApiProperty()
  code!: string;
}
