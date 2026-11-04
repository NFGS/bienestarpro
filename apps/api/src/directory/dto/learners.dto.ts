import {
  IsBoolean,
  IsEmail,
  IsIn,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  MinLength,
} from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';
import {
  CONSENT_SUBJECT_TYPES,
  KNOWN_POLICY_VERSIONS,
  type ConsentSubjectType,
} from '../../common/consent';
import { NormalizeEmail } from '../../common/email';

import { PaginationQueryDto } from '../../common/pagination.dto';

export class LearnerQueryDto extends PaginationQueryDto {
  @IsOptional()
  @IsUUID()
  groupId?: string;
}

export class CreateLearnerDto {
  @IsUUID()
  @ApiProperty()
  groupId!: string;

  @IsString()
  @MinLength(6)
  @MaxLength(20)
  @ApiProperty()
  document!: string;

  @IsString()
  @MinLength(3)
  @MaxLength(160)
  @ApiProperty()
  fullName!: string;

  /** Se guarda normalizado (minúsculas, sin espacios; vacío = sin correo). Único por centro (D1b). */
  @IsOptional()
  @NormalizeEmail()
  @IsEmail()
  @MaxLength(160)
  email?: string | null;

  /** Menor de edad: su consentimiento debe otorgarlo el representante legal (ADR-0011 D4). */
  @IsOptional()
  @IsBoolean()
  isMinor?: boolean;
}

export class UpdateLearnerDto {
  @IsOptional()
  @IsString()
  @MinLength(3)
  @MaxLength(160)
  fullName?: string;

  /** Se guarda normalizado; `null` o vacío quita el correo. El vínculo con la cuenta sigue al correo (D1b). */
  @IsOptional()
  @NormalizeEmail()
  @IsEmail()
  @MaxLength(160)
  email?: string | null;

  @IsOptional()
  @IsIn(['activo', 'retirado'])
  status?: 'activo' | 'retirado';

  @IsOptional()
  @IsBoolean()
  isMinor?: boolean;
}

export class GrantConsentDto {
  /**
   * Versión del aviso de privacidad aceptada (RF-11): una de `KNOWN_POLICY_VERSIONS`. Una versión
   * desconocida se rechaza: el texto libre permitía registrar autorizaciones sobre avisos que no
   * existen (SEG-07).
   */
  @IsString()
  @IsIn([...KNOWN_POLICY_VERSIONS], {
    message: `La versión del aviso de privacidad no es válida. Versiones vigentes: ${KNOWN_POLICY_VERSIONS.join(', ')}.`,
  })
  @ApiProperty()
  policyVersion!: string;

  /** Quién autoriza: `titular` (por defecto) o `representante_legal` (obligatorio para menores de edad). */
  @IsOptional()
  @IsIn([...CONSENT_SUBJECT_TYPES], {
    message: 'Indica quién autoriza: «titular» o «representante_legal».',
  })
  subjectType?: ConsentSubjectType;

  /** Nombre del representante legal (obligatorio si autoriza el representante). */
  @IsOptional()
  @IsString()
  @MinLength(3)
  @MaxLength(160)
  guardianName?: string;

  /** Documento del representante legal (obligatorio si autoriza el representante). */
  @IsOptional()
  @IsString()
  @MinLength(5)
  @MaxLength(20)
  guardianDocument?: string;

  /**
   * Referencia a la evidencia de la autorización (p. ej. radicado o ubicación del formato firmado).
   * El documento no se carga aquí.
   */
  @IsOptional()
  @IsString()
  @MinLength(3)
  @MaxLength(200)
  evidenceRef?: string;
}
