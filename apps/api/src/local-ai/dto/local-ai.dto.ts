import {
  IsIn,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
} from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

const SOURCE_TYPES = ['txt', 'md', 'html', 'pdf', 'docx'] as const;

export class CreateAiDocumentDto {
  @IsString()
  @MinLength(3)
  @MaxLength(200)
  @ApiProperty()
  title!: string;

  @IsOptional()
  @IsString()
  @MaxLength(255)
  sourceName?: string;

  @IsIn(SOURCE_TYPES)
  @ApiProperty()
  sourceType!: (typeof SOURCE_TYPES)[number];

  /** Texto pegado. Obligatorio si no se envía un archivo en base64. */
  @IsOptional()
  @IsString()
  @MaxLength(500_000)
  content?: string;

  /** Archivo binario (PDF/DOCX) o de texto, en base64; el sidecar lo extrae localmente. */
  @IsOptional()
  @IsString()
  @MaxLength(8_000_000)
  fileBase64?: string;

  @IsOptional()
  @IsString()
  @MaxLength(255)
  fileName?: string;
}

export class ReindexAiDocumentDto {
  /** Texto nuevo; si se omite y no hay archivo, se reindexan los fragmentos actuales. */
  @IsOptional()
  @IsString()
  @MaxLength(500_000)
  content?: string;

  @IsOptional()
  @IsString()
  @MaxLength(8_000_000)
  fileBase64?: string;

  @IsOptional()
  @IsString()
  @MaxLength(255)
  fileName?: string;
}

export class QueryAiDto {
  @IsString()
  @MinLength(3)
  @MaxLength(2000)
  @ApiProperty()
  question!: string;
}

export class ClassifyAiDto {
  @IsString()
  @MinLength(3)
  @MaxLength(8000)
  @ApiProperty()
  text!: string;
}
