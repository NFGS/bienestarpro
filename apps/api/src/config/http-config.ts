/**
 * Configuración de red de la API (SEG-10, SEG-11): dirección de escucha, proxy de
 * confianza, límite de cuerpo y límites de uso. Funciones puras: no leen `process.env`
 * por su cuenta. `env.validation.ts` usa los validadores; `main.ts` usa `readHttpConfig`.
 */
import { isIP } from 'node:net';
import { parseBoolean } from './env-values';
import type { EnvSource } from './env.validation';

export const DEFAULT_PORT = 3001;
/** Fuera de producción la API solo escucha en el equipo local, salvo que se indique otra cosa. */
export const DEFAULT_DEV_HOST = '127.0.0.1';
/** Límite de cuerpo por defecto: 1 MiB (el valor por defecto de Fastify, ahora explícito). */
export const DEFAULT_BODY_LIMIT_BYTES = 1_048_576;
export const BODY_LIMIT_MIN_BYTES = 1_024;
export const BODY_LIMIT_MAX_BYTES = 104_857_600;

export const DEFAULT_RATE_LIMIT_MAX = 300;
export const DEFAULT_RATE_LIMIT_WINDOW_SECONDS = 60;
export const DEFAULT_LOGIN_RATE_LIMIT_MAX = 10;
export const DEFAULT_PUBLIC_RATE_LIMIT_MAX = 30;

/** Valores de `trustProxy` de Fastify que admite esta API: booleano o lista de IP/CIDR/preajustes. */
export type TrustProxySetting = boolean | string[];

export interface RateLimitSettings {
  /** Si es `false` no se registra el limitador (solo pruebas o depuración). */
  enabled: boolean;
  /** Máximo de peticiones por IP y ventana para el resto de la API. */
  max: number;
  /** Duración de la ventana, en segundos (aplica a los tres grupos). */
  windowSeconds: number;
  /** Máximo por IP y ventana para POST /api/auth/login. */
  loginMax: number;
  /** Máximo por IP y ventana para /api/public/*. */
  publicMax: number;
  /** Con valor, el contador vive en Redis (compartido entre instancias); sin valor, en memoria. */
  redisUrl?: string;
}

export interface HttpConfig {
  host: string;
  port: number;
  trustProxy: TrustProxySetting;
  bodyLimit: number;
  rateLimit: RateLimitSettings;
  /** Cabecera Strict-Transport-Security: solo con NODE_ENV=production. */
  hsts: boolean;
}

const TRUST_PROXY_PRESETS: ReadonlySet<string> = new Set([
  'loopback',
  'linklocal',
  'uniquelocal',
]);

function isBlank(value: string | undefined): boolean {
  return value === undefined || value.trim() === '';
}

/** IPv4 o IPv6 literal, o `localhost`. */
export function isValidHost(host: string): boolean {
  return host === 'localhost' || isIP(host) !== 0;
}

function isValidProxyEntry(entry: string): boolean {
  if (TRUST_PROXY_PRESETS.has(entry)) {
    return true;
  }
  const [address, prefix, ...rest] = entry.split('/');
  if (rest.length > 0 || address === undefined) {
    return false;
  }
  const version = isIP(address);
  if (version === 0) {
    return false;
  }
  if (prefix === undefined) {
    return true;
  }
  const bits = Number(prefix);
  return /^\d{1,3}$/.test(prefix) && bits >= 0 && bits <= (version === 4 ? 32 : 128);
}

/**
 * Interpreta TRUST_PROXY:
 * - vacío o `false`: no se confía en ninguna cabecera X-Forwarded-* (valor por defecto);
 * - `true`: se confía en todas (solo si la API NO es alcanzable sin pasar por el proxy);
 * - lista separada por comas de IP, CIDR o preajustes (`loopback`, `linklocal`, `uniquelocal`):
 *   solo se confía en las cabeceras que envían esos proxies.
 * Un número de saltos NO se admite: Fastify 5 lo trata como "no confiar en nadie" (falla
 * cerrado), así que `TRUST_PROXY=1` dejaría a todos los clientes con la IP del proxy sin avisar.
 * `trustProxyProblem` lo rechaza con un mensaje que lo explica.
 */
export function parseTrustProxy(raw: string | undefined): TrustProxySetting {
  const value = (raw ?? '').trim();
  if (value === '' || value.toLowerCase() === 'false') {
    return false;
  }
  if (value.toLowerCase() === 'true') {
    return true;
  }
  return value
    .split(',')
    .map((entry) => entry.trim())
    .filter((entry) => entry !== '');
}

export function trustProxyProblem(raw: string | undefined): string | undefined {
  if (isBlank(raw)) {
    return undefined;
  }
  if (/^\d+$/.test((raw as string).trim())) {
    return `TRUST_PROXY: un número de saltos («${(raw as string).trim()}») no es admitido: Fastify 5 no confiaría en ningún proxy. Indica la IP o el CIDR del proxy, o un preajuste (loopback, linklocal, uniquelocal).`;
  }
  const setting = parseTrustProxy(raw);
  if (typeof setting === 'boolean') {
    return undefined;
  }
  if (setting.length === 0) {
    return 'TRUST_PROXY: la lista está vacía; usa false, true o IP/CIDR/preajustes separados por comas.';
  }
  const invalid = setting.find((entry) => !isValidProxyEntry(entry));
  return invalid === undefined
    ? undefined
    : `TRUST_PROXY: «${invalid}» no es una IP, un CIDR ni un preajuste válido (loopback, linklocal, uniquelocal).`;
}

export function hostProblem(raw: string | undefined): string | undefined {
  if (isBlank(raw)) {
    return undefined;
  }
  return isValidHost((raw as string).trim())
    ? undefined
    : `HOST: «${(raw as string).trim()}» no es una dirección IP válida (usa 127.0.0.1, 0.0.0.0, ::1, ::, etc.).`;
}

function integerOr(raw: string | undefined, fallback: number): number {
  return isBlank(raw) ? fallback : Number(raw);
}

/**
 * Configuración de red ya validada. Con `production` exige HOST de forma explícita: si
 * falta, lanza un error (la validación de arranque lo habría detectado antes).
 */
export function readHttpConfig(env: EnvSource, production: boolean): HttpConfig {
  const configuredHost = (env.HOST ?? '').trim();
  if (configuredHost === '' && production) {
    throw new Error(
      'HOST es obligatorio con NODE_ENV=production (p. ej. 0.0.0.0 dentro de un contenedor, 127.0.0.1 si el proxy corre en el mismo equipo).',
    );
  }
  return {
    host: configuredHost === '' ? DEFAULT_DEV_HOST : configuredHost,
    port: integerOr(env.PORT, DEFAULT_PORT),
    trustProxy: parseTrustProxy(env.TRUST_PROXY),
    bodyLimit: integerOr(env.BODY_LIMIT_BYTES, DEFAULT_BODY_LIMIT_BYTES),
    rateLimit: {
      enabled: parseBoolean(env.RATE_LIMIT_ENABLED) ?? true,
      max: integerOr(env.RATE_LIMIT_MAX, DEFAULT_RATE_LIMIT_MAX),
      windowSeconds: integerOr(env.RATE_LIMIT_WINDOW, DEFAULT_RATE_LIMIT_WINDOW_SECONDS),
      loginMax: integerOr(env.RATE_LIMIT_LOGIN_MAX, DEFAULT_LOGIN_RATE_LIMIT_MAX),
      publicMax: integerOr(env.RATE_LIMIT_PUBLIC_MAX, DEFAULT_PUBLIC_RATE_LIMIT_MAX),
      redisUrl: isBlank(env.REDIS_URL) ? undefined : (env.REDIS_URL as string).trim(),
    },
    hsts: production,
  };
}
