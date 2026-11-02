import { IsOptional, IsString, Matches, MaxLength, MinLength } from 'class-validator';
import { CENTER_CODE_MESSAGE, CENTER_CODE_PATTERN, NormalizeCenterCode } from './center-code';

export class UpdateCenterDto {
  @IsOptional()
  @IsString()
  @MinLength(3)
  @MaxLength(120)
  name?: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  region?: string;

  /** Código corto único. `null` lo quita; omitirlo lo deja como está. */
  @IsOptional()
  @NormalizeCenterCode()
  @IsString()
  @Matches(CENTER_CODE_PATTERN, { message: CENTER_CODE_MESSAGE })
  code?: string | null;
}
