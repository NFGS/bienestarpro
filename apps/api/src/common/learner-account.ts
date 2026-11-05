import { and, eq, isNull, ne, or, sql } from 'drizzle-orm';
import type { Database } from '../db/db.module';
import { learners, users } from '../db/schema';
import { normalizeEmail } from './email';

export type LearnerRow = typeof learners.$inferSelect;

/**
 * Vínculo aprendiz↔cuenta (paquete D1b, hallazgo L4).
 *
 * REGLA
 *   1. Vínculo explícito: `learners.user_id`. Un usuario se vincula a lo sumo a un aprendiz
 *      (`learners_user_id_unique`).
 *   2. Respaldo: sin vínculo, el correo NORMALIZADO del aprendiz igual al de la cuenta. Es
 *      inequívoco porque el correo del aprendiz es único por centro (`learners_center_email_unique`),
 *      el de la cuenta es único en el sistema y RLS limita la búsqueda al centro del contexto.
 *   3. El vínculo sigue al correo: se fija al crear el aprendiz o su cuenta (lo que ocurra después)
 *      y se recalcula al cambiar el correo del aprendiz. La migración 0026 lo rellenó donde el correo
 *      coincidía de forma inequívoca.
 *
 * Todas las funciones requieren el `db` de `withTenant` del centro (RLS de `learners`).
 */

/**
 * Aprendiz ACTIVO de la cuenta: el vinculado a ella o, si no hay vínculo, el de su mismo correo
 * normalizado. Un aprendiz vinculado a OTRA cuenta nunca se toma por correo. `null` si la cuenta no
 * corresponde a un aprendiz activo del centro.
 */
export async function findLearnerForAccount(
  db: Database,
  account: { id: string; email: string },
): Promise<LearnerRow | null> {
  const email = normalizeEmail(account.email);
  const ofAccount = email
    ? or(
        eq(learners.userId, account.id),
        and(isNull(learners.userId), eq(learners.email, email)),
      )
    : eq(learners.userId, account.id);
  const [learner] = await db
    .select()
    .from(learners)
    .where(and(eq(learners.status, 'activo'), ofAccount))
    // El vínculo explícito gana al respaldo por correo.
    .orderBy(sql`${learners.userId} is null`)
    .limit(1);
  return learner ?? null;
}

/**
 * Cuenta del centro con ese correo (normalizado), o `null`. `users` tiene RLS por centro: el centro se
 * filtra de forma explícita y el correo de la cuenta es único, así que hay a lo sumo una.
 */
export async function findUserIdByEmail(
  db: Database,
  centerId: string,
  email: string | null | undefined,
): Promise<string | null> {
  const normalized = normalizeEmail(email);
  if (!normalized) {
    return null;
  }
  const [user] = await db
    .select({ id: users.id })
    .from(users)
    .where(and(eq(users.centerId, centerId), eq(users.email, normalized)))
    .limit(1);
  return user?.id ?? null;
}

/**
 * Cuenta que se vincula a un aprendiz con ese correo: la del mismo centro y correo, si no está
 * vinculada ya a OTRO aprendiz (`exceptLearnerId` es el propio aprendiz al editarlo).
 */
export async function linkableUserId(
  db: Database,
  centerId: string,
  email: string | null,
  exceptLearnerId?: string,
): Promise<string | null> {
  const userId = await findUserIdByEmail(db, centerId, email);
  if (!userId) {
    return null;
  }
  const [taken] = await db
    .select({ id: learners.id })
    .from(learners)
    .where(
      and(
        eq(learners.userId, userId),
        exceptLearnerId ? ne(learners.id, exceptLearnerId) : undefined,
      ),
    )
    .limit(1);
  return taken ? null : userId;
}
