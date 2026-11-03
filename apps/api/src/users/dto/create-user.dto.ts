import {
  IsEmail,
  IsIn,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  MinLength,
} from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { APP_ROLES } from '../../auth/roles.constants';
import type { AppRole } from '../../auth/roles.constants';

export class CreateUserDto {
  @ApiProperty({ example: '1234567890' })
  @IsString()
  @MinLength(6)
  @MaxLength(20)
  document!: string;

  @ApiProperty({ example: 'persona@sena.edu.co' })
  @IsEmail()
  @MaxLength(160)
  email!: string;

  @ApiProperty({ example: 'Ana Pérez' })
  @IsString()
  @MinLength(3)
  @MaxLength(120)
  name!: string;

  @ApiProperty({ example: 'ClaveSegura123*', description: 'Clave temporal; se cambia al ingresar.' })
  @IsString()
  @MinLength(8)
  @MaxLength(128)
  password!: string;

  @ApiProperty({ example: 'coordinacion', enum: [...APP_ROLES] })
  @IsIn([...APP_ROLES])
  role!: AppRole;

  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID()
  centerId?: string;
}
