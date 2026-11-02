/**
 * Vidas de las sesiones (ADR-0021), en segundos. Solo constantes y sin importaciones: las usan la
 * validación del entorno (`config/env.validation.ts`) y la configuración de sesiones
 * (`auth/session-config.ts`) sin crear una dependencia circular entre ellas.
 */

/** Token de acceso: 15 min por defecto (`JWT_ACCESS_TTL`; máximo 30 min). */
export const DEFAULT_ACCESS_TTL_SECONDS = 900;
/** Ventana deslizante del refresh: 12 h sin renovar (`REFRESH_IDLE_TTL`). */
export const DEFAULT_REFRESH_IDLE_TTL_SECONDS = 12 * 60 * 60;
/** Máximo absoluto de una familia: 7 días (`REFRESH_ABSOLUTE_TTL`). */
export const DEFAULT_REFRESH_ABSOLUTE_TTL_SECONDS = 7 * 24 * 60 * 60;
/** Inactividad en computador compartido: 30 min (`SHARED_DEVICE_IDLE_TTL`). */
export const DEFAULT_SHARED_DEVICE_IDLE_TTL_SECONDS = 30 * 60;

/** Rangos admitidos para cada variable. */
export const SESSION_TTL_LIMITS = {
  JWT_ACCESS_TTL: { min: 1, max: 30 * 60 },
  REFRESH_IDLE_TTL: { min: 5 * 60, max: 7 * 24 * 60 * 60 },
  REFRESH_ABSOLUTE_TTL: { min: 60 * 60, max: 30 * 24 * 60 * 60 },
  SHARED_DEVICE_IDLE_TTL: { min: 60, max: 12 * 60 * 60 },
} as const;
