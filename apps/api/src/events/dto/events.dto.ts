import {
  IsBoolean,
  IsIn,
  IsInt,
  IsISO8601,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';
import { JOURNEYS } from '../../directory/dto/groups.dto';

export class CreateEventDto {
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  @ApiProperty()
  date!: string;

  @IsIn([...JOURNEYS])
  @ApiProperty()
  journey!: string;

  @IsOptional()
  @IsISO8601()
  confirmationDeadline?: string;

  @IsOptional()
  @IsISO8601()
  reminderAt?: string;
}

import { PaginationQueryDto } from '../../common/pagination.dto';

export class EventQueryDto extends PaginationQueryDto {
  @IsOptional()
  @IsIn(['borrador', 'activo', 'cerrado'])
  status?: string;
}

export class PublishEventDto {
  @IsOptional()
  @IsISO8601()
  confirmationDeadline?: string;
}

export class AdjustQuotaDto {
  @IsInt()
  @Min(0)
  @Max(10000)
  @ApiProperty()
  quota!: number;

  @IsString()
  @MinLength(3)
  @MaxLength(200)
  @ApiProperty()
  reason!: string;
}

export class DeliveryDto {
  @IsIn(['qr', 'manual'])
  @ApiProperty()
  method!: 'qr' | 'manual';

  /** Método QR: token del aprendiz. */
  @IsOptional()
  @IsUUID()
  qrToken?: string;

  /** Método manual: aprendiz (búsqueda por documento se resuelve en el cliente). */
  @IsOptional()
  @IsUUID()
  learnerId?: string;

  /** Idempotencia para sincronización offline (UUID generado en el cliente). */
  @IsUUID()
  @ApiProperty()
  clientUuid!: string;

  /** Motivo (obligatorio en manual; requerido al autorizar excepciones). */
  @IsOptional()
  @IsString()
  @MaxLength(200)
  reason?: string;

  /** Autoriza la entrega sin confirmación previa (CU-14 FA-2). */
  @IsOptional()
  @IsBoolean()
  override?: boolean;
}

export class PublicConfirmationDto {
  @IsUUID()
  @ApiProperty()
  token!: string;

  @IsBoolean()
  @ApiProperty()
  attending!: boolean;
}
