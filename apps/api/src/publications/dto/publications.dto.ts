import {
  ArrayMaxSize,
  IsArray,
  IsDateString,
  IsIn,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
  ValidateNested,
} from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';

export class PublicationSegmentDto {
  @IsIn(['programa', 'ficha', 'jornada'])
  @ApiProperty()
  segmentType!: 'programa' | 'ficha' | 'jornada';

  @IsString()
  @MinLength(3)
  @MaxLength(60)
  @ApiProperty()
  segmentValue!: string;
}

export class CreatePublicationDto {
  @IsIn(['noticia', 'campana'])
  @ApiProperty()
  type!: 'noticia' | 'campana';

  @IsString()
  @MinLength(3)
  @MaxLength(160)
  @ApiProperty()
  title!: string;

  @IsString()
  @MinLength(5)
  @MaxLength(2000)
  @ApiProperty()
  content!: string;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(200)
  @ValidateNested({ each: true })
  @Type(() => PublicationSegmentDto)
  segments?: PublicationSegmentDto[];
}

export class SchedulePublicationDto {
  @IsDateString()
  @ApiProperty()
  scheduledAt!: string;
}

export class UpdatePublicationDto {
  @IsOptional()
  @IsString()
  @MinLength(3)
  @MaxLength(160)
  title?: string;

  @IsOptional()
  @IsString()
  @MinLength(5)
  @MaxLength(2000)
  content?: string;
}

export class PublicationMetricDto {
  @IsIn(['view', 'read', 'click'])
  @ApiProperty()
  event!: 'view' | 'read' | 'click';
}
