import { and, eq, inArray, or } from 'drizzle-orm';
import { hasValidConsent } from '../common/consent';
import { normalizeEmail } from '../common/email';
import type { Database } from '../db/db.module';
import { learners, users } from '../db/schema';

/** Destinatario tal como lo entrega un productor a `enqueue`. */
export interface EnqueueRecipient {
  /** Cuenta del destinatario. Si falta, `enqueue` la resuelve (ver `resolveRecipients`). */
  userId?: string | null;
  /**
   * Registro de aprendiz (M9) del destinatario, si lo es. Con él `enqueue` resuelve la cuenta por el
   * vínculo explícito y exige consentimiento vigente. Si se indica y no existe en el centro, el
   * destinatario se descarta (falla cerrado: no se puede verificar su consentimiento).
   */
  learnerId?: string | null;
  name: string;
  email?: string | null;
  phone?: string | null;
  /** Variables adicionales por destinatario (p. ej. confirmUrl único). */
  payload?: Record<string, unknown>;
}

/** Destinatario listo para escribir en `notifications`. */
export interface ResolvedRecipient {
  userId: string | null;
  learnerId: string | null;
  name: string;
  /** Normalizado (minúsculas, sin espacios). */
  email: string | null;
  phone: string | null;
  payload?: Record<string, unknown>;
}

export interface RecipientResolution {
  recipients: ResolvedRecipient[];
  /** Destinatarios descartados por ser aprendices sin consentimiento vigente (o desconocidos). */
  excludedWithoutConsent: number;
}

interface LearnerMatch {
  id: string;
  userId: string | null;
  email: string | null;
  consented: boolean;
}

function distinct(values: (string | null | undefined)[]): string[] {
  return [...new Set(values.filter((value): value is string => Boolean(value)))];
}

/**
 * Resolución de destinatarios de `enqueue` (paquete D1b, hallazgos L4 y SEG-07). Corre DENTRO de la
 * transacción del productor (RLS del centro) y en lote: dos consultas por llamada, sin importar
 * cuántos destinatarios haya (ninguna por destinatario).
 *
 *   1. APRENDIZ: cada destinatario se asocia a su registro de aprendiz del centro, en este orden: por
 *      `learnerId`; por su cuenta (`learners.user_id = userId`); o por su correo normalizado (si ese
 *      aprendiz no está vinculado a otra cuenta). Así cubre también a quien se convoca como persona
 *      a una reunión y es aprendiz.
 *   2. CONSENTIMIENTO: si corresponde a un aprendiz sin consentimiento vigente, NO se le escribe
 *      aviso (RF-11, RN-09; decisión «vigente» en `common/consent.ts`). Defensa en profundidad:
 *      `resolveSegmentLearners` ya los excluye; esto cubre a los productores que no pasan por ella
 *      (convocatorias de M1, personas convocadas) y a los futuros.
 *   3. CUENTA: la indicada; si no, la del vínculo explícito del aprendiz; si no, la cuenta DEL MISMO
 *      CENTRO con ese correo normalizado. Con ella el despachador aplica preferencias y horario
 *      silencioso (RF-24, RN-05). Una cuenta de otro centro nunca se toma.
 */
export async function resolveRecipients(
  db: Database,
  centerId: string,
  input: readonly EnqueueRecipient[],
): Promise<RecipientResolution> {
  if (input.length === 0) {
    return { recipients: [], excludedWithoutConsent: 0 };
  }
  const prepared = input.map((recipient) => ({
    ...recipient,
    email: normalizeEmail(recipient.email),
  }));

  const learnerIds = distinct(prepared.map((recipient) => recipient.learnerId));
  const userIds = distinct(prepared.map((recipient) => recipient.userId));
  const emails = distinct(prepared.map((recipient) => recipient.email));
  const lookups = [
    learnerIds.length > 0 ? inArray(learners.id, learnerIds) : undefined,
    userIds.length > 0 ? inArray(learners.userId, userIds) : undefined,
    emails.length > 0 ? inArray(learners.email, emails) : undefined,
  ].filter((condition) => condition !== undefined);
  const found: LearnerMatch[] =
    lookups.length > 0
      ? await db
          .select({
            id: learners.id,
            userId: learners.userId,
            email: learners.email,
            consented: hasValidConsent(),
          })
          .from(learners)
          .where(or(...lookups))
      : [];
  const byId = new Map(found.map((learner) => [learner.id, learner]));
  const byUserId = new Map(
    found.filter((learner) => learner.userId).map((learner) => [learner.userId as string, learner]),
  );
  const byEmail = new Map(
    found.filter((learner) => learner.email).map((learner) => [learner.email as string, learner]),
  );

  let excludedWithoutConsent = 0;
  const kept: { recipient: (typeof prepared)[number]; learner?: LearnerMatch }[] = [];
  for (const recipient of prepared) {
    let learner: LearnerMatch | undefined;
    if (recipient.learnerId) {
      learner = byId.get(recipient.learnerId);
      if (!learner) {
        excludedWithoutConsent += 1;
        continue;
      }
    } else if (recipient.userId && byUserId.has(recipient.userId)) {
      learner = byUserId.get(recipient.userId);
    } else if (recipient.email) {
      const candidate = byEmail.get(recipient.email);
      if (candidate && (candidate.userId === null || candidate.userId === recipient.userId)) {
        learner = candidate;
      }
    }
    if (learner && !learner.consented) {
      excludedWithoutConsent += 1;
      continue;
    }
    kept.push({ recipient, learner });
  }

  const needAccount = distinct(
    kept
      .filter(({ recipient, learner }) => !recipient.userId && !learner?.userId)
      .map(({ recipient }) => recipient.email),
  );
  const accounts =
    needAccount.length > 0
      ? await db
          .select({ id: users.id, email: users.email })
          .from(users)
          .where(and(eq(users.centerId, centerId), inArray(users.email, needAccount)))
      : [];
  const accountByEmail = new Map(accounts.map((account) => [account.email, account.id]));

  return {
    recipients: kept.map(({ recipient, learner }) => ({
      userId:
        recipient.userId ??
        learner?.userId ??
        (recipient.email ? accountByEmail.get(recipient.email) : undefined) ??
        null,
      learnerId: learner?.id ?? null,
      name: recipient.name,
      email: recipient.email,
      phone: recipient.phone ?? null,
      payload: recipient.payload,
    })),
    excludedWithoutConsent,
  };
}
