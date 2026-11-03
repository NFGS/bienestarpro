import { IsOptional, IsString, Matches, MaxLength, MinLength } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';
import { CENTER_CODE_MESSAGE, CENTER_CODE_PATTERN, NormalizeCenterCode } from './center-code';

export class CreateCenterDto {
  @IsString()
  @MinLength(3)
  @MaxLength(120)
  @ApiProperty()
  name!: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  region?: string;

  /** Código corto único, p. ej. «CCYT» (opcional). */
  @IsOptional()
  @NormalizeCenterCode()
  @IsString()
  @Matches(CENTER_CODE_PATTERN, { message: CENTER_CODE_MESSAGE })
  code?: string;
}
