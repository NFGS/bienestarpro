import {
  ArrayMinSize,
  ArrayMaxSize,
  IsArray,
  IsIn,
  IsInt,
  IsOptional,
  Max,
  Min,
  IsString,
  IsUrl,
  IsUUID,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';

export const NOTIFICATION_TYPES = [
  'evento_convocatoria',
  'evento_recordatorio',
  'reunion_aviso',
  'generico',
] as const;

export const NOTIFICATION_CHANNELS = ['push', 'whatsapp', 'email'] as const;

/**
 * Origen de un aviso (`notifications.source_type`): el recurso de negocio que lo generó. M2 no
 * depende de M1: cualquier módulo que avise consulta sus acuses por aquí.
 */
export const NOTIFICATION_SOURCE_TYPES = ['event', 'publication', 'survey', 'meeting', 'report'] as const;
export type NotificationSourceType = (typeof NOTIFICATION_SOURCE_TYPES)[number];

/** `GET /notifications?sourceType=&sourceId=`: ambos son obligatorios (nunca un listado sin filtro). */
export class NotificationsBySourceQueryDto {
  @IsIn([...NOTIFICATION_SOURCE_TYPES])
  @ApiProperty()
  sourceType!: NotificationSourceType;

  @IsUUID()
  @ApiProperty()
  sourceId!: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  offset?: number;
}

export class CreateTemplateDto {
  @IsIn([...NOTIFICATION_TYPES])
  @ApiProperty()
  type!: string;

  @IsIn([...NOTIFICATION_CHANNELS])
  @ApiProperty()
  channel!: string;

  @IsString()
  @MinLength(5)
  @MaxLength(2000)
  @ApiProperty()
  content!: string;
}

export class UpdateTemplateDto {
  @IsString()
  @MinLength(5)
  @MaxLength(2000)
  @ApiProperty()
  content!: string;
}

export class PushSubscriptionDto {
  @IsUrl({ require_protocol: true })
  @MaxLength(2048)
  @ApiProperty()
  endpoint!: string;

  @IsString()
  @MinLength(16)
  @MaxLength(200)
  @ApiProperty()
  p256dh!: string;

  @IsString()
  @MinLength(8)
  @MaxLength(100)
  @ApiProperty()
  auth!: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  userAgent?: string;
}

export class RemovePushSubscriptionDto {
  @IsUrl({ require_protocol: true })
  @MaxLength(2048)
  @ApiProperty()
  endpoint!: string;
}

export class NotificationReceiptDto {
  @IsIn(['delivered', 'read'])
  @ApiProperty()
  status!: 'delivered' | 'read';
}

export class PreferencesDto {
  /**
   * Canales habilitados, en el orden en que se prueban (RF-24, RN-11): solo por ellos se avisa.
   * Una lista vacía se rechaza (D1b): «ningún canal» guardaría avisos que nunca salen, y la
   * interfaz muestra una lista vacía como «todos los canales».
   */
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(200)
  @ArrayMinSize(1, {
    message:
      'Elige al menos un canal para recibir los avisos (push, WhatsApp o correo electrónico).',
  })
  @IsIn([...NOTIFICATION_CHANNELS], { each: true })
  channels?: string[];

  @IsOptional()
  @Matches(/^([01]\d|2[0-3]):[0-5]\d$/)
  quietHoursStart?: string;

  @IsOptional()
  @Matches(/^([01]\d|2[0-3]):[0-5]\d$/)
  quietHoursEnd?: string;
}

/**
 * Acuse de entrega que devuelven `GET /notifications?sourceType=&sourceId=` y
 * `GET /events/:id/notifications` (RF-26).
 *
 * Es un contrato de salida explícito (SEG-21): el servicio selecciona solo estas columnas.
 * Quedan fuera `payload`, que lleva el enlace con el token de confirmación de cada
 * aprendiz, y los datos que la pantalla de acuses no necesita (teléfono, usuario destino,
 * aprendiz destino, centro y bandeja de salida). Agregar un campo aquí es una decisión de
 * seguridad: `statusReason` (D1b) se agregó porque es un código de una lista cerrada
 * (`NOTIFICATION_REASON`), sin datos personales, y explica por qué un aviso no salió
 * (`skipped`, `cancelled`) o salió como excepción (crítico en horario silencioso).
 */
export interface NotificationAckDto {
  id: string;
  eventId: string | null;
  type: string;
  recipientName: string | null;
  recipientEmail: string | null;
  channelAttempted: string | null;
  channelEffective: string | null;
  status: string;
  statusReason: string | null;
  templateVersion: number | null;
  attempts: number;
  lastError: string | null;
  createdAt: Date;
  updatedAt: Date;
}
