/**
 * Contador de intentos fallidos y bloqueo de cuenta (RF-01, SEG-04, L3).
 *
 * Cada transición es UNA sentencia UPDATE ... RETURNING: PostgreSQL toma el candado de la
 * fila, así que diez intentos paralelos se serializan y no se pierde ninguna suma (leer y
 * luego escribir permitía que todos leyeran 0 y nunca se alcanzara el bloqueo). El tiempo
 * (`now()`) lo pone la base, no cada instancia de la API.
 */
import { and, eq, isNull, lt, lte, or, sql } from 'drizzle-orm';
import type { Database } from '../db/db.module';
import { users } from '../db/schema';

/** RF-01: bloqueo tras 5 intentos fallidos, 15 minutos. */
export const MAX_FAILED_ATTEMPTS = 5;
export const LOCK_MINUTES = 15;

export interface FailedAttemptState {
  failedAttempts: number;
  lockedUntil: Date | null;
}

export function isLockActive(lockedUntil: Date | null, now: number = Date.now()): lockedUntil is Date {
  return lockedUntil !== null && lockedUntil.getTime() > now;
}

/** Segundos que faltan para que termine el bloqueo (al menos 1). */
export function lockRetryAfterSeconds(lockedUntil: Date, now: number = Date.now()): number {
  return Math.max(1, Math.ceil((lockedUntil.getTime() - now) / 1000));
}

/**
 * Registra un fallo (contraseña o TOTP). Reglas, evaluadas sobre la fila ya bloqueada:
 *   - bloqueo vigente: no cambia nada (el contador no sigue subiendo ni se alarga el bloqueo);
 *   - bloqueo vencido: este fallo abre un ciclo nuevo (contador = 1, sin bloqueo);
 *   - sin bloqueo: suma 1 y, al llegar a MAX_FAILED_ATTEMPTS, bloquea LOCK_MINUTES.
 * El contador nunca supera MAX_FAILED_ATTEMPTS. Devuelve el estado resultante.
 */
export async function registerFailedAttempt(
  db: Database,
  userId: string,
): Promise<FailedAttemptState> {
  const [row] = await db
    .update(users)
    .set({
      failedAttempts: sql`case
        when ${users.lockedUntil} > now() then ${users.failedAttempts}
        when ${users.lockedUntil} is not null then 1
        else least(${users.failedAttempts} + 1, ${MAX_FAILED_ATTEMPTS}::int)
      end`,
      lockedUntil: sql`case
        when ${users.lockedUntil} > now() then ${users.lockedUntil}
        when ${users.lockedUntil} is not null then null
        when ${users.failedAttempts} + 1 >= ${MAX_FAILED_ATTEMPTS}::int
          then now() + make_interval(mins => ${LOCK_MINUTES}::int)
        else null
      end`,
    })
    .where(eq(users.id, userId))
    .returning({
      failedAttempts: users.failedAttempts,
      lockedUntil: users.lockedUntil,
    });
  if (!row) {
    // La cuenta desapareció entre la lectura y el fallo: no hay contador que actualizar.
    return { failedAttempts: 0, lockedUntil: null };
  }
  return row;
}

/**
 * Cierra un ingreso completo (contraseña y, si el rol lo exige, TOTP): reinicia el contador y
 * guarda el paso TOTP aceptado. Es condicional para no deshacer una decisión concurrente:
 *   - no actúa sobre una cuenta que quedó bloqueada mientras se verificaba la contraseña;
 *   - solo avanza `totp_last_step` (el mismo código no puede aceptarse dos veces en paralelo).
 * Devuelve `false` si no se aplicó (la cuenta se bloqueó o el paso ya estaba usado).
 */
export async function commitSuccessfulLogin(
  db: Database,
  userId: string,
  totpStep: number | null,
): Promise<boolean> {
  const conditions = [
    eq(users.id, userId),
    or(isNull(users.lockedUntil), lte(users.lockedUntil, sql`now()`)),
  ];
  if (totpStep !== null) {
    conditions.push(
      or(isNull(users.totpLastStep), lt(users.totpLastStep, totpStep)),
    );
  }
  const rows = await db
    .update(users)
    .set({
      failedAttempts: 0,
      lockedUntil: null,
      ...(totpStep === null ? {} : { totpLastStep: totpStep }),
    })
    .where(and(...conditions))
    .returning({ id: users.id });
  return rows.length > 0;
}
