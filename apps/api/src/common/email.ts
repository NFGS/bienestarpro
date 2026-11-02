import { Transform } from 'class-transformer';

/**
 * Correo NORMALIZADO (paquete D1b, hallazgo L4): sin espacios alrededor y en minúsculas; vacío =
 * `null`. Es la forma en que se guardan `users.email` (ingreso) y `learners.email` (restricción
 * `learners_email_normalized`, migración 0026), así que dos correos son el mismo si y solo si su
 * forma normalizada coincide. Todo lo que compare o guarde correos de aprendices pasa por aquí.
 */
export function normalizeEmail(value: string | null | undefined): string | null {
  if (value === null || value === undefined) {
    return null;
  }
  const normalized = value.trim().toLowerCase();
  return normalized === '' ? null : normalized;
}

/**
 * DTO: normaliza ANTES de validar, para que « Ana@Correo.CO » sea válido y llegue al servicio como
 * «ana@correo.co». Un texto vacío o de solo espacios queda en `null` (sin correo). Un valor que no
 * es texto se deja tal cual: lo rechaza la validación, no esta función.
 */
export const NormalizeEmail = (): PropertyDecorator =>
  Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? normalizeEmail(value) : value,
  );
