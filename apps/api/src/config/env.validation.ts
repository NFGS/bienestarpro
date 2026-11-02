import {
  MODULE_CATALOG,
  MODULE_KEYS,
  availableModuleKeys,
  isModuleKey,
} from '../center-modules/module-catalog';
import type { ModuleKey } from '../center-modules/module-catalog';
import { LOG_LEVELS, isLogLevel } from '../logging/log-levels';
import {
  DEFAULT_REFRESH_ABSOLUTE_TTL_SECONDS,
  DEFAULT_REFRESH_IDLE_TTL_SECONDS,
  DEFAULT_SHARED_DEVICE_IDLE_TTL_SECONDS,
  SESSION_TTL_LIMITS,
} from '../auth/session-ttl';
import { booleanProblem, parseBoolean } from './env-values';
import {
  BODY_LIMIT_MAX_BYTES,
  BODY_LIMIT_MIN_BYTES,
  hostProblem,
  trustProxyProblem,
} from './http-config';
import {
  describeLowQuality,
  detectLowQualitySecret,
  findPlaceholderMarker,
} from './secret-quality';

/** Lectura de variables de entorno (en la práctica, `process.env`). */
export type EnvSource = Readonly<Record<string, string | undefined>>;

/** Longitud mínima de JWT_SECRET en producción (caracteres). */
export const JWT_SECRET_MIN_LENGTH = 32;

/** Longitud mínima de la clave del rol de aplicación en producción (caracteres). */
export const APP_DB_PASSWORD_MIN_LENGTH = 24;

const GENERATE_HINT =
  'Genera una con: python3 -c "import secrets; print(secrets.token_hex(32))"';

const KNOWN_NODE_ENVS: ReadonlySet<string> = new Set([
  '',
  'development',
  'test',
  'production',
]);

/** Contraseñas de base de datos notoriamente comunes (comparación exacta, sin distinguir mayúsculas). */
const COMMON_PASSWORDS: ReadonlySet<string> = new Set([
  'postgres',
  'admin',
  'root',
  'secret',
  'test',
  'bienestarpro',
  '123456',
  '12345678',
]);

export interface EnvValidationResult {
  /** `true` con NODE_ENV=production: las reglas estrictas están activas. */
  strict: boolean;
  /** Avisos que no detienen el arranque (solo aparecen fuera de producción). */
  warnings: string[];
}

function formatProblems(problems: readonly string[]): string {
  const noun = problems.length === 1 ? 'problema' : 'problemas';
  return [
    `Configuración inválida: ${problems.length} ${noun} en las variables de entorno.`,
    ...problems.map((problem, index) => `  ${index + 1}. ${problem}`),
    'Corrígelos en apps/api/.env o en el entorno del despliegue (plantilla: apps/api/.env.example; receta de producción: infra/README.md).',
  ].join('\n');
}

/** Error único que agrupa todos los problemas de configuración encontrados. */
export class EnvValidationError extends Error {
  readonly problems: readonly string[];

  constructor(problems: readonly string[]) {
    super(formatProblems(problems));
    this.name = 'EnvValidationError';
    this.problems = problems;
  }
}

function normalizeNodeEnv(env: EnvSource): string {
  return (env.NODE_ENV ?? '').trim().toLowerCase();
}

/** `true` cuando NODE_ENV es «production» (sin distinguir mayúsculas ni espacios). */
export function isProductionEnv(env: EnvSource): boolean {
  return normalizeNodeEnv(env) === 'production';
}

/** `true` si la variable existe y no es solo espacios en blanco. */
function hasValue(value: string | undefined): value is string {
  return value !== undefined && value.trim() !== '';
}

function parseUrl(raw: string): URL | undefined {
  try {
    return new URL(raw);
  } catch {
    return undefined;
  }
}

/**
 * Problema de una clave del rol de aplicación, o `undefined` si es aceptable.
 * Fuera de producción solo se exige que no esté vacía; en producción, al menos
 * 24 caracteres y sin marcadores de ejemplo ni patrones repetitivos.
 */
export function checkAppDbPassword(
  password: string,
  production: boolean,
): string | undefined {
  if (password.trim() === '') {
    return 'está vacía';
  }
  if (!production) {
    return undefined;
  }
  if (password.length < APP_DB_PASSWORD_MIN_LENGTH) {
    return `mide ${password.length} caracteres; en producción se requieren al menos ${APP_DB_PASSWORD_MIN_LENGTH}`;
  }
  const reason = detectLowQualitySecret(password);
  return reason === undefined ? undefined : describeLowQuality(reason);
}

/** Problema de la contraseña incluida en DATABASE_URL (solo producción), sin exigir longitud. */
function databaseUrlPasswordProblem(password: string): string | undefined {
  if (password === '') {
    return 'no incluye contraseña: el rol de aplicación debe autenticarse con clave';
  }
  if (COMMON_PASSWORDS.has(password.toLowerCase())) {
    return 'usa una contraseña común';
  }
  if (findPlaceholderMarker(password) !== undefined) {
    return 'usa una contraseña de ejemplo o de desarrollo (contiene un marcador conocido)';
  }
  return undefined;
}

/**
 * Lista de orígenes de CORS_ORIGINS: separados por coma, sin espacios sobrantes ni
 * elementos vacíos. La usan la validación de arranque y `main.ts`, de modo que lo que
 * se valida es exactamente lo que se aplica.
 */
export function parseCorsOrigins(raw: string): string[] {
  return raw
    .split(',')
    .map((origin) => origin.trim())
    .filter((origin) => origin !== '');
}

export interface ModulesAvailableParse {
  /** Claves de módulo válidas que la variable lista, sin repetir y en el orden del catálogo. */
  readonly listed: readonly ModuleKey[];
  /** Entradas que no son claves de módulo (errata). Si hay alguna, `available` no es fiable. */
  readonly unknown: readonly string[];
  /** Claves válidas cuyo módulo aún no existe en esta versión: se ignoran. */
  readonly notImplemented: readonly ModuleKey[];
  /**
   * Módulos disponibles en el despliegue, en el orden del catálogo: los núcleo (siempre) más lo
   * implementado que se liste, o todo lo implementado si la variable está ausente o vacía.
   */
  readonly available: readonly ModuleKey[];
}

/**
 * Interpreta `MODULES_AVAILABLE` (ADR-0019): claves separadas por comas, sin distinguir
 * mayúsculas ni espacios. Ausente, en blanco o solo comas = todos los implementados. Los
 * módulos núcleo siempre están disponibles aunque no se listen. La usan la validación de
 * arranque y el registro de módulos, de modo que lo que se valida es lo que se aplica.
 */
export function parseModulesAvailable(raw: string | undefined): ModulesAvailableParse {
  const entries = (raw ?? '')
    .split(',')
    .map((entry) => entry.trim().toLowerCase())
    .filter((entry) => entry !== '');
  const listedKeys = new Set<ModuleKey>();
  const unknown: string[] = [];
  for (const entry of entries) {
    if (isModuleKey(entry)) {
      listedKeys.add(entry);
    } else if (!unknown.includes(entry)) {
      unknown.push(entry);
    }
  }
  const listed = MODULE_KEYS.filter((key) => listedKeys.has(key));
  const notImplemented = MODULE_CATALOG.filter(
    (definition) => listedKeys.has(definition.key) && !definition.implemented,
  ).map((definition) => definition.key);
  return {
    listed,
    unknown,
    notImplemented,
    available: [...availableModuleKeys(MODULE_CATALOG, listed)],
  };
}

function corsProblems(raw: string): string[] {
  const origins = parseCorsOrigins(raw);
  if (origins.length === 0) {
    return ['no contiene ningún origen'];
  }
  const problems: string[] = [];
  for (const origin of origins) {
    if (origin.includes('*')) {
      problems.push(`«${origin}» usa comodín; lista cada origen de forma explícita`);
      continue;
    }
    const url = parseUrl(origin);
    if (url === undefined) {
      problems.push(`«${origin}» no es una URL válida`);
      continue;
    }
    if (url.protocol !== 'https:') {
      // `host` no incluye credenciales: es seguro mostrarlo.
      problems.push(`«${url.protocol}//${url.host}» debe usar https`);
    } else if (
      url.pathname !== '/' ||
      url.search !== '' ||
      url.hash !== '' ||
      url.username !== '' ||
      url.password !== ''
    ) {
      problems.push(
        'un origen incluye ruta, parámetros o credenciales; debe ser solo https://host[:puerto]',
      );
    } else if (url.origin !== origin) {
      // Sin credenciales a estas alturas: es seguro mostrar el origen. El navegador envía
      // el origen canónico; una barra final, un puerto 443 explícito o mayúsculas en el
      // host harían que CORS no coincidiera nunca, sin ningún error visible.
      problems.push(
        `«${origin}» debe escribirse como «${url.origin}» (sin barra final ni puerto 443 explícito, y con el host en minúsculas), que es lo que envía el navegador`,
      );
    }
  }
  return problems;
}

/** Acumula problemas: los «errores» detienen el arranque y los «avisos» no. */
class Report {
  readonly errors: string[] = [];
  readonly warnings: string[] = [];

  constructor(readonly strict: boolean) {}

  /** Problema que bloquea el arranque en cualquier entorno. */
  error(message: string): void {
    this.errors.push(message);
  }

  /** Bloquea en producción; fuera de ella solo genera una advertencia. */
  strictOnly(message: string): void {
    (this.strict ? this.errors : this.warnings).push(message);
  }

  warn(message: string): void {
    this.warnings.push(message);
  }
}

function validateNodeEnv(env: EnvSource, report: Report): void {
  const normalized = normalizeNodeEnv(env);
  if (KNOWN_NODE_ENVS.has(normalized)) {
    return;
  }
  const shown = (env.NODE_ENV ?? '').trim();
  if (normalized.startsWith('prod')) {
    report.error(
      `NODE_ENV: «${shown}» parece una errata de «production». Usa «production» (reglas estrictas), «development» o «test».`,
    );
  } else {
    report.warn(
      `NODE_ENV: «${shown}» no es un valor reconocido (development, test, production); se aplican las reglas de desarrollo.`,
    );
  }
}

function validateDatabaseUrl(env: EnvSource, report: Report): void {
  const raw = env.DATABASE_URL;
  if (!hasValue(raw)) {
    report.error(
      'DATABASE_URL: falta. Es obligatoria en todos los entornos (rol de aplicación, p. ej. postgres://bienestarpro_app:clave@host:5432/bienestarpro).',
    );
    return;
  }
  const url = parseUrl(raw);
  if (url === undefined || !['postgres:', 'postgresql:'].includes(url.protocol)) {
    report.error(
      'DATABASE_URL: no es una URL de PostgreSQL válida (postgres://usuario:clave@host:puerto/base).',
    );
    return;
  }
  if (!report.strict) {
    return;
  }
  let password = url.password;
  try {
    password = decodeURIComponent(url.password);
  } catch {
    // Secuencia % mal formada: se evalúa el texto tal cual.
  }
  const problem = databaseUrlPasswordProblem(password);
  if (problem !== undefined) {
    report.error(`DATABASE_URL: ${problem}.`);
  }
}

function validateJwtSecret(env: EnvSource, report: Report): void {
  const secret = env.JWT_SECRET;
  if (!hasValue(secret)) {
    report.error(
      `JWT_SECRET: falta. Es obligatoria en todos los entornos y no tiene valor por defecto. ${GENERATE_HINT}`,
    );
    return;
  }
  if (secret.length < JWT_SECRET_MIN_LENGTH) {
    report.strictOnly(
      `JWT_SECRET: mide ${secret.length} caracteres y se requieren al menos ${JWT_SECRET_MIN_LENGTH}. ${GENERATE_HINT}`,
    );
  }
  const reason = detectLowQualitySecret(secret);
  if (reason !== undefined) {
    report.strictOnly(`JWT_SECRET: ${describeLowQuality(reason)}. ${GENERATE_HINT}`);
  }
}

function validateTotpKey(env: EnvSource, report: Report): void {
  const key = env.TOTP_ENCRYPTION_KEY;
  if (!hasValue(key)) {
    report.error(
      `TOTP_ENCRYPTION_KEY: falta. Es obligatoria en todos los entornos: hexadecimal de 32 bytes (64 caracteres). ${GENERATE_HINT}`,
    );
    return;
  }
  if (!/^[0-9a-fA-F]{64}$/.test(key)) {
    report.error(
      `TOTP_ENCRYPTION_KEY: debe ser hexadecimal de 32 bytes (64 caracteres, solo 0-9 y a-f); la actual mide ${key.length} caracteres o contiene otros símbolos. ${GENERATE_HINT}`,
    );
    return;
  }
  const reason = detectLowQualitySecret(key);
  if (reason !== undefined) {
    report.strictOnly(
      `TOTP_ENCRYPTION_KEY: ${describeLowQuality(reason)}. ${GENERATE_HINT}`,
    );
  }
}

function validateInteger(
  env: EnvSource,
  report: Report,
  name: string,
  min: number,
  max: number,
): void {
  const raw = env[name];
  if (!hasValue(raw)) {
    return;
  }
  const value = Number(raw);
  if (!Number.isInteger(value) || value < min || value > max) {
    report.error(`${name}: debe ser un entero entre ${min} y ${max} (valor recibido: «${raw}»).`);
  }
}

function validateServiceUrl(
  env: EnvSource,
  report: Report,
  name: string,
  protocols: readonly string[],
  shape: string,
  whyRequired: string,
): void {
  const raw = env[name];
  if (!hasValue(raw)) {
    if (report.strict) {
      report.error(`${name}: falta. Es obligatoria en producción (${whyRequired}).`);
    }
    return;
  }
  const url = parseUrl(raw);
  if (url === undefined || !protocols.includes(url.protocol)) {
    report.strictOnly(`${name}: no es una URL válida (${shape}).`);
  }
}

function validateCors(env: EnvSource, report: Report): void {
  if (!report.strict) {
    return;
  }
  const raw = env.CORS_ORIGINS;
  if (!hasValue(raw)) {
    report.error(
      'CORS_ORIGINS: falta. En producción debe listar de forma explícita los orígenes permitidos (https, sin comodines), p. ej. https://bienestarpro.ejemplo.edu.co.',
    );
    return;
  }
  for (const problem of corsProblems(raw)) {
    report.error(`CORS_ORIGINS: ${problem}.`);
  }
}

function validateAppDbPassword(env: EnvSource, report: Report): void {
  const password = env.APP_DB_PASSWORD;
  if (!report.strict || !hasValue(password)) {
    return;
  }
  const problem = checkAppDbPassword(password, true);
  if (problem !== undefined) {
    report.error(`APP_DB_PASSWORD: ${problem}.`);
  }
}

/**
 * Red y límites de uso (SEG-10, SEG-11).
 * - HOST: obligatorio en producción (escuchar en 0.0.0.0 o en 127.0.0.1 es una decisión de
 *   despliegue, no un valor por defecto); fuera de producción, por defecto 127.0.0.1.
 * - TRUST_PROXY: sin definir, la API ignora X-Forwarded-For. Detrás de un proxy inverso eso
 *   hace que todos los clientes compartan la IP del proxy y, con ella, los límites de uso.
 */
function validateNetwork(env: EnvSource, report: Report): void {
  if (report.strict && !hasValue(env.HOST)) {
    report.error(
      'HOST: falta. En producción debe definirse de forma explícita: 0.0.0.0 si la API corre en un contenedor detrás de Caddy, o 127.0.0.1 si el proxy corre en el mismo equipo.',
    );
  } else {
    const problem = hostProblem(env.HOST);
    if (problem !== undefined) {
      report.error(problem);
    }
  }

  const proxyProblem = trustProxyProblem(env.TRUST_PROXY);
  if (proxyProblem !== undefined) {
    report.error(proxyProblem);
  } else if (report.strict && !hasValue(env.TRUST_PROXY)) {
    report.warn(
      'TRUST_PROXY: no está definida. Si la API está detrás de Caddy u otro proxy inverso, actívala (p. ej. TRUST_PROXY=uniquelocal con Caddy en una red de Docker, TRUST_PROXY=loopback si Caddy corre en el mismo equipo, o la IP/CIDR del proxy); si no, todos los clientes comparten la IP del proxy y los límites de uso se agotan para todos a la vez. Si la API se expone sin proxy, déjala sin definir o usa TRUST_PROXY=false.',
    );
  }

  validateInteger(env, report, 'BODY_LIMIT_BYTES', BODY_LIMIT_MIN_BYTES, BODY_LIMIT_MAX_BYTES);

  const enabledProblem = booleanProblem('RATE_LIMIT_ENABLED', env.RATE_LIMIT_ENABLED);
  if (enabledProblem !== undefined) {
    report.error(enabledProblem);
  } else if (report.strict && parseBoolean(env.RATE_LIMIT_ENABLED) === false) {
    report.warn(
      'RATE_LIMIT_ENABLED=false: el limitador de uso está apagado en producción; úsalo solo para diagnóstico.',
    );
  }
  validateInteger(env, report, 'RATE_LIMIT_MAX', 1, 1_000_000);
  validateInteger(env, report, 'RATE_LIMIT_WINDOW', 1, 86_400);
  validateInteger(env, report, 'RATE_LIMIT_LOGIN_MAX', 1, 100_000);
  validateInteger(env, report, 'RATE_LIMIT_PUBLIC_MAX', 1, 100_000);
}

/** Registro de eventos (SEG-18): nivel y eco del correo de desarrollo. */
function validateLogging(env: EnvSource, report: Report): void {
  const level = env.LOG_LEVEL;
  if (hasValue(level) && !isLogLevel(level.trim().toLowerCase())) {
    report.error(
      `LOG_LEVEL: «${level.trim()}» no es válido; usa uno de ${LOG_LEVELS.join(', ')}.`,
    );
  }
  const echoProblem = booleanProblem('NOTIFICATIONS_DEV_ECHO', env.NOTIFICATIONS_DEV_ECHO);
  if (echoProblem !== undefined) {
    report.error(echoProblem);
  } else if (report.strict && parseBoolean(env.NOTIFICATIONS_DEV_ECHO) === true) {
    report.error(
      'NOTIFICATIONS_DEV_ECHO: no puede ser true en producción (escribiría el cuerpo de los correos, con sus enlaces y tokens, en los registros).',
    );
  }
}

/** Recorta una entrada de texto libre antes de mostrarla en un mensaje (puede venir de una errata o de un valor pegado por error). */
function shortened(value: string, max = 40): string {
  return value.length > max ? `${value.slice(0, max)}…` : value;
}

/** Entero de una variable ya validada por `validateInteger`, o `fallback` si falta o no es válido. */
function integerOf(env: EnvSource, name: string, fallback: number): number {
  const raw = env[name];
  const value = Number(raw);
  return hasValue(raw) && Number.isInteger(value) ? value : fallback;
}

/**
 * Sesiones (ADR-0021), en segundos: el acceso no pasa de 30 min; la ventana deslizante del refresh
 * no supera su máximo absoluto, y la de computador compartido no supera la ventana normal.
 */
function validateSessionTtls(env: EnvSource, report: Report): void {
  for (const [name, range] of Object.entries(SESSION_TTL_LIMITS)) {
    validateInteger(env, report, name, range.min, range.max);
  }
  const idle = integerOf(env, 'REFRESH_IDLE_TTL', DEFAULT_REFRESH_IDLE_TTL_SECONDS);
  const absolute = integerOf(env, 'REFRESH_ABSOLUTE_TTL', DEFAULT_REFRESH_ABSOLUTE_TTL_SECONDS);
  const shared = integerOf(env, 'SHARED_DEVICE_IDLE_TTL', DEFAULT_SHARED_DEVICE_IDLE_TTL_SECONDS);
  if (idle > absolute) {
    report.error(
      `REFRESH_IDLE_TTL (${idle} s) no puede superar REFRESH_ABSOLUTE_TTL (${absolute} s): la ventana sin renovar debe caber en el máximo de la sesión.`,
    );
  }
  if (shared > idle) {
    report.error(
      `SHARED_DEVICE_IDLE_TTL (${shared} s) no puede superar REFRESH_IDLE_TTL (${idle} s): en un computador compartido la sesión debe cerrarse antes, no después.`,
    );
  }
}

/**
 * Módulos disponibles en el despliegue (ADR-0019). Una clave desconocida detiene el arranque
 * (casi siempre es una errata y el módulo quedaría apagado sin que nadie lo note); listar un
 * módulo que todavía no existe solo avisa.
 */
function validateModulesAvailable(env: EnvSource, report: Report): void {
  const { unknown, notImplemented } = parseModulesAvailable(env.MODULES_AVAILABLE);
  if (unknown.length > 0) {
    const shown = unknown.map((entry) => `«${shortened(entry)}»`).join(', ');
    report.error(
      `MODULES_AVAILABLE: ${shown} ${
        unknown.length === 1 ? 'no es una clave de módulo conocida' : 'no son claves de módulo conocidas'
      }. Claves válidas: ${MODULE_KEYS.join(', ')}.`,
    );
  }
  if (notImplemented.length > 0) {
    const shown = notImplemented.map((key) => `«${key}»`).join(', ');
    report.warn(
      `MODULES_AVAILABLE: ${shown} ${
        notImplemented.length === 1 ? 'todavía no está construido y se ignora' : 'todavía no están construidos y se ignoran'
      } hasta que ${notImplemented.length === 1 ? 'exista' : 'existan'} su código.`,
    );
  }
}

/**
 * Valida la configuración del proceso (SEG-03). Función pura: no lee
 * `process.env` ni imprime nada.
 *
 * - Siempre obligatorias: JWT_SECRET, TOTP_ENCRYPTION_KEY (64 hex) y DATABASE_URL.
 * - Con NODE_ENV=production, además: JWT_SECRET de 32+ caracteres sin marcadores
 *   de ejemplo, REDIS_URL, SMTP_URL, CORS_ORIGINS explícito (https, sin comodines)
 *   y claves de base de datos que no sean de desarrollo.
 * - Además en producción: HOST explícito (0.0.0.0 o 127.0.0.1) y NOTIFICATIONS_DEV_ECHO
 *   distinto de true. Sin TRUST_PROXY en producción hay una advertencia (límites de uso).
 * - Fuera de producción, un secreto débil o un marcador solo genera advertencias.
 * - MODULES_AVAILABLE (opcional, en cualquier entorno): una clave desconocida es un error; listar
 *   un módulo que aún no existe solo avisa (ADR-0019).
 *
 * Acumula todos los problemas y lanza un único `EnvValidationError`.
 * Los mensajes nunca incluyen valores secretos.
 */
export function validateEnv(env: EnvSource): EnvValidationResult {
  const strict = isProductionEnv(env);
  const report = new Report(strict);

  validateNodeEnv(env, report);
  validateDatabaseUrl(env, report);
  validateJwtSecret(env, report);
  validateTotpKey(env, report);
  validateSessionTtls(env, report);
  validateInteger(env, report, 'PORT', 1, 65535);
  validateInteger(env, report, 'DATABASE_POOL_MAX', 1, 200);
  validateServiceUrl(
    env,
    report,
    'REDIS_URL',
    ['redis:', 'rediss:'],
    'redis://host:6379',
    'colas de notificaciones y recordatorios',
  );
  validateServiceUrl(
    env,
    report,
    'SMTP_URL',
    ['smtp:', 'smtps:'],
    'smtps://usuario:clave@host:465',
    'sin SMTP el canal de correo escribiría destinatarios y enlaces en la salida estándar',
  );
  validateCors(env, report);
  validateAppDbPassword(env, report);
  validateNetwork(env, report);
  validateLogging(env, report);
  validateModulesAvailable(env, report);

  if (report.errors.length > 0) {
    throw new EnvValidationError(report.errors);
  }
  return { strict, warnings: report.warnings };
}
