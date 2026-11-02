import { Transform } from 'class-transformer';

/** Código corto de un centro (ADR-0019): mayúsculas y dígitos, de 2 a 12 caracteres. Igual que `centers_code_format`. */
export const CENTER_CODE_PATTERN = /^[A-Z0-9]{2,12}$/;

export const CENTER_CODE_MESSAGE =
  'El código del centro debe tener de 2 a 12 caracteres: letras mayúsculas (A-Z) y dígitos (0-9), sin espacios ni símbolos.';

/**
 * Quita espacios y pasa a mayúsculas, para que «ccyt » y «CCYT» sean el mismo código. Un valor
 * que no es texto se deja tal cual: lo rechaza la validación, no esta función.
 */
export const NormalizeCenterCode = (): PropertyDecorator =>
  Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim().toUpperCase() : value,
  );
