import {
  IsBoolean,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class LoginDto {
  /** Documento o correo (ADR-0006: login simple para perfiles no técnicos). */
  @ApiProperty({ example: 'CCYT-123456', description: 'Documento o correo institucional.' })
  @IsString()
  @MinLength(4)
  @MaxLength(120)
  @ApiProperty()
  identifier!: string;

  @ApiProperty({ example: 'ClaveSegura123*', description: 'Contraseña de la cuenta.' })
  @IsString()
  @MinLength(8)
  @MaxLength(128)
  @ApiProperty()
  password!: string;

  /** Código TOTP de 6 dígitos (RF-05), requerido si el rol lo exige. */
  @ApiPropertyOptional({ example: '123456' })
  @IsOptional()
  @IsString()
  @Matches(/^\d{6}$/)
  totpCode?: string;

  /**
   * «Estoy en un computador compartido» (ADR-0021 §4): la familia usa SHARED_DEVICE_IDLE_TTL como
   * ventana y la cookie es de sesión (muere al cerrar el navegador). Desmarcada por defecto.
   */
  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @IsBoolean()
  sharedDevice?: boolean;
}
