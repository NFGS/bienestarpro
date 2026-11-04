import { ConflictException } from '@nestjs/common';
import { isUniqueViolation, uniqueViolationConstraint } from '../db/db-errors';

/** 409 que dice qué dato del aprendiz se repite dentro del centro. */
export function learnerConflict(error: unknown): ConflictException | undefined {
  if (!isUniqueViolation(error)) return undefined;
  switch (uniqueViolationConstraint(error)) {
    case 'learners_center_email_unique':
      return new ConflictException('Ya existe un aprendiz con ese correo en el centro');
    case 'learners_user_id_unique':
      return new ConflictException(
        'La cuenta con ese correo ya está vinculada a otro aprendiz del centro',
      );
    default:
      return new ConflictException('Ya existe un aprendiz con ese documento en el centro');
  }
}
