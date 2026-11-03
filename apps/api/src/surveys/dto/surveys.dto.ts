import { Type } from 'class-transformer';
import {
  ArrayNotEmpty,
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class SurveyOptionDto {
  @IsString()
  @MinLength(1)
  @MaxLength(160)
  @ApiProperty()
  label!: string;
}

export class SurveyQuestionDto {
  @IsString()
  @MinLength(3)
  @MaxLength(300)
  @ApiProperty()
  text!: string;

  @IsIn(['unica', 'multiple', 'escala'])
  @ApiProperty()
  type!: 'unica' | 'multiple' | 'escala';

  @IsOptional()
  @IsBoolean()
  required?: boolean;

  /** Opciones para unica/multiple. */
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(200)
  @ValidateNested({ each: true })
  @Type(() => SurveyOptionDto)
  options?: SurveyOptionDto[];

  /** Rango para preguntas de escala. */
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(10)
  scaleMin?: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(10)
  scaleMax?: number;
}

export class SurveySegmentDto {
  @IsIn(['programa', 'ficha', 'jornada'])
  @ApiProperty()
  segmentType!: 'programa' | 'ficha' | 'jornada';

  @IsString()
  @MinLength(3)
  @MaxLength(60)
  @ApiProperty()
  segmentValue!: string;
}

export class CreateSurveyDto {
  @IsString()
  @MinLength(3)
  @MaxLength(160)
  @ApiProperty()
  title!: string;

  @IsString()
  @MinLength(3)
  @MaxLength(1000)
  @ApiProperty()
  description!: string;

  @IsBoolean()
  @ApiProperty()
  anonymous!: boolean;

  /** Umbral de respuestas para desgloses en encuestas anónimas (RN-08). */
  @IsOptional()
  @IsInt()
  @Min(5)
  @Max(100)
  minResponses?: number;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(200)
  @ValidateNested({ each: true })
  @Type(() => SurveyQuestionDto)
  questions?: SurveyQuestionDto[];

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(200)
  @ValidateNested({ each: true })
  @Type(() => SurveySegmentDto)
  segments?: SurveySegmentDto[];
}

export class UpdateSurveyDto {
  @IsOptional()
  @IsString()
  @MinLength(3)
  @MaxLength(160)
  title?: string;

  @IsOptional()
  @IsString()
  @MinLength(3)
  @MaxLength(1000)
  description?: string;

  @IsOptional()
  @IsBoolean()
  anonymous?: boolean;

  @IsOptional()
  @IsInt()
  @Min(5)
  @Max(100)
  minResponses?: number;

  /** Reemplaza la estructura de preguntas (solo en borrador). */
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(200)
  @ValidateNested({ each: true })
  @Type(() => SurveyQuestionDto)
  questions?: SurveyQuestionDto[];

  /** Reemplaza los segmentos (solo en borrador). */
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(200)
  @ValidateNested({ each: true })
  @Type(() => SurveySegmentDto)
  segments?: SurveySegmentDto[];
}

export class SurveyAnswerDto {
  @IsUUID()
  @ApiProperty()
  questionId!: string;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(200)
  @IsUUID(undefined, { each: true })
  optionIds?: string[];

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(10)
  scaleValue?: number;
}

export class SubmitSurveyDto {
  @IsArray()
  @ArrayMaxSize(200)
  @ArrayNotEmpty()
  @ValidateNested({ each: true })
  @Type(() => SurveyAnswerDto)
  @ApiProperty()
  answers!: SurveyAnswerDto[];
}
