/**
 * Configuración de las sesiones (ADR-0021): vidas del token de acceso y del de renovación, atributo
 * `Secure` de la cookie y orígenes admitidos para el control CSRF. Se lee una vez del entorno
 * (`readSessionConfig`); las pruebas la sustituyen con `overrideProvider(SESSION_CONFIG)` y usan un
 * reloj manual (`SESSION_CLOCK`) para recorrer vencimientos sin esperar ni fijar fechas.
 */
import { isProductionEnv, parseCorsOrigins } from '../config/env.validation';
import type { EnvSource } from '../config/env.validation';
import {
  DEFAULT_ACCESS_TTL_SECONDS,
  DEFAULT_REFRESH_ABSOLUTE_TTL_SECONDS,
  DEFAULT_REFRESH_IDLE_TTL_SECONDS,
  DEFAULT_SHARED_DEVICE_IDLE_TTL_SECONDS,
} from './session-ttl';

/** Conservación de las filas de `refresh_tokens` tras el máximo absoluto (purga). */
export const REFRESH_ROW_RETENTION_DAYS = 30;

/** Origen de la web en desarrollo (Vite); coincide con el valor por defecto de CORS en `main.ts`. */
export const DEFAULT_DEV_ORIGIN = 'http://localhost:5173';

export interface SessionConfig {
  accessTtlSeconds: number;
  idleTtlSeconds: number;
  absoluteTtlSeconds: number;
  sharedDeviceIdleTtlSeconds: number;
  /**
   * `always`: la cookie lleva `Secure` siempre (producción). `auto`: solo si la página llega por
   * https (desarrollo en `http://localhost`, donde algunos navegadores no aceptan cookies `Secure`).
   */
  secureCookie: 'always' | 'auto';
  /** Orígenes admitidos en `Origin` para ingresar, renovar y cerrar sesión (CORS_ORIGINS). */
  allowedOrigins: readonly string[];
}

export interface SessionClock {
  now(): Date;
}

export const SESSION_CONFIG = Symbol('SESSION_CONFIG');
export const SESSION_CLOCK = Symbol('SESSION_CLOCK');

export const systemSessionClock: SessionClock = { now: () => new Date() };

function seconds(raw: string | undefined, fallback: number): number {
  const value = Number(raw);
  return raw !== undefined && raw.trim() !== '' && Number.isInteger(value) && value > 0
    ? value
    : fallback;
}

/** Configuración ya validada por `validateEnv` (los valores fuera de rango no llegan aquí). */
export function readSessionConfig(env: EnvSource = process.env): SessionConfig {
  return {
    accessTtlSeconds: seconds(env.JWT_ACCESS_TTL, DEFAULT_ACCESS_TTL_SECONDS),
    idleTtlSeconds: seconds(env.REFRESH_IDLE_TTL, DEFAULT_REFRESH_IDLE_TTL_SECONDS),
    absoluteTtlSeconds: seconds(env.REFRESH_ABSOLUTE_TTL, DEFAULT_REFRESH_ABSOLUTE_TTL_SECONDS),
    sharedDeviceIdleTtlSeconds: seconds(
      env.SHARED_DEVICE_IDLE_TTL,
      DEFAULT_SHARED_DEVICE_IDLE_TTL_SECONDS,
    ),
    secureCookie: isProductionEnv(env) ? 'always' : 'auto',
    allowedOrigins: parseCorsOrigins(env.CORS_ORIGINS ?? DEFAULT_DEV_ORIGIN),
  };
}
