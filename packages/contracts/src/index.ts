/**
 * Superficie pública compartida del monorepo BienestarPro.
 *
 * Regla del proyecto (AGENTS.md): no romper la API pública sin actualizar
 * este paquete. El sidecar Python mantiene el mismo contrato de salud de
 * forma manual (apps/ai/app/main.py) hasta la Fase 5.
 */

/** Prefijo global de la API core (NestJS). */
export const API_PREFIX = '/api';

/** Contrato de salud, idéntico en la API core y en el sidecar de IA. */
export interface HealthResponse {
  status: 'ok';
  service: 'api' | 'ai';
  version: string;
  /** Fecha y hora en formato ISO 8601 (UTC). */
  timestamp: string;
}


/** Claves del registro de módulos (ADR-0019). */
export const MODULE_KEYS = [
  'administration',
  'directory',
  'notifications',
  'emergency_contacts',
  'publications',
  'surveys',
  'meetings',
  'reports',
  'local_ai',
  'snacks',
  'equipment',
] as const;

export type ModuleKey = (typeof MODULE_KEYS)[number];

/** Usuario visible en la sesión (sin datos sensibles). */
export interface SessionUser {
  id: string;
  name: string;
  email: string;
  role: string;
  centerId: string | null;
}

/** Respuesta de ingreso, renovación y cambio de contraseña (ADR-0021). */
export interface SessionResponse {
  accessToken: string;
  expiresIn: number;
  user: SessionUser;
  totpEnrollmentRequired: boolean;
  mustChangePassword: boolean;
  sharedDevice: boolean;
  idleTimeoutSeconds: number | null;
}

/** Módulo tal como lo ve la sesión (`GET /me/modules`). */
export interface MyModule {
  id: string;
  key: ModuleKey;
  name: string;
  core: boolean;
  enabled: boolean;
  available: boolean;
}

export interface MyModulesResponse {
  centerId: string | null;
  modules: MyModule[];
}

export type { paths, components, operations } from './openapi';
