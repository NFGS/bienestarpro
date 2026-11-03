import { IsString, MaxLength, MinLength } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

/**
 * CU-44 / SEG-12. La política (longitud mínima, claves comunes, distinta de la actual) la aplica
 * el servicio (`auth/password-policy.ts`) para responder con mensajes claros en español; aquí solo
 * se acotan los tipos y el tamaño (cada intento cuesta una verificación Argon2).
 */
export class ChangePasswordDto {
  @IsString()
  @MinLength(1)
  @MaxLength(128)
  @ApiProperty()
  currentPassword!: string;

  @IsString()
  @MinLength(1)
  @MaxLength(128)
  @ApiProperty()
  newPassword!: string;
}
