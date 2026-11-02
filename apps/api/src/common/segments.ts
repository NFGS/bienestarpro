import { BadRequestException } from '@nestjs/common';
import { and, eq } from 'drizzle-orm';
import type { Database } from '../db/db.module';
import { groups, learners, programs } from '../db/schema';
import { JOURNEYS } from '../directory/dto/groups.dto';
import { hasValidConsent } from './consent';
import { findLearnerForAccount } from './learner-account';

/** Referencia de segmento compartida por M6 (publicaciones) y M7 (encuestas). */
export interface SegmentRef {
  segmentType: string;
  segmentValue: string;
}

export interface SegmentLearner {
  id: string;
  fullName: string;
  email: string | null;
}

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Valida que el segmento (programa | ficha | jornada) exista en el centro. */
export async function validateSegment(
  db: Database,
  segment: SegmentRef,
): Promise<void> {
  if (segment.segmentType === 'jornada') {
    if (!JOURNEYS.includes(segment.segmentValue as (typeof JOURNEYS)[number])) {
      throw new BadRequestException('Jornada inválida');
    }
    return;
  }
  if (!UUID_PATTERN.test(segment.segmentValue)) {
    throw new BadRequestException('Identificador de segmento inválido');
  }
  if (segment.segmentType === 'ficha') {
    const [group] = await db
      .select()
      .from(groups)
      .where(eq(groups.id, segment.segmentValue))
      .limit(1);
    if (!group) {
      throw new BadRequestException('La ficha indicada no existe');
    }
    return;
  }
  const [program] = await db
    .select()
    .from(programs)
    .where(eq(programs.id, segment.segmentValue))
    .limit(1);
  if (!program) {
    throw new BadRequestException('El programa indicado no existe');
  }
}

/**
 * Resuelve los aprendices activos del segmento (sin segmentos = todo el centro) a los que se les
 * puede avisar: los que tienen consentimiento VIGENTE (RF-11, RN-09; paquete D1b, SEG-07). Quien
 * lo revocó, quien nunca lo otorgó y el menor de edad sin autorización de su representante legal
 * quedan fuera de las difusiones (publicaciones, encuestas y fichas convocadas a reuniones). Ver la
 * decisión «vigente, no solo no revocado» en `common/consent.ts`.
 */
export async function resolveSegmentLearners(
  db: Database,
  segments: SegmentRef[],
): Promise<SegmentLearner[]> {
  const map = new Map<string, SegmentLearner>();
  const add = (learner: {
    id: string;
    fullName: string;
    email: string | null;
  }): void => {
    map.set(learner.id, {
      id: learner.id,
      fullName: learner.fullName,
      email: learner.email,
    });
  };
  const reachable = and(eq(learners.status, 'activo'), hasValidConsent());

  if (segments.length === 0) {
    const all = await db.select().from(learners).where(reachable);
    for (const learner of all) {
      add(learner);
    }
    return [...map.values()];
  }

  for (const segment of segments) {
    if (segment.segmentType === 'ficha') {
      const rows = await db
        .select()
        .from(learners)
        .where(and(eq(learners.groupId, segment.segmentValue), reachable));
      for (const learner of rows) {
        add(learner);
      }
      continue;
    }
    const column =
      segment.segmentType === 'jornada' ? groups.journey : groups.programId;
    const rows = await db
      .select({ learner: learners })
      .from(learners)
      .innerJoin(groups, eq(learners.groupId, groups.id))
      .where(and(eq(column, segment.segmentValue), reachable));
    for (const row of rows) {
      add(row.learner);
    }
  }
  return [...map.values()];
}

/** Ubicación de un lector en la estructura del centro: con ella se decide si un segmento lo incluye. */
export interface SegmentReader {
  groupId: string;
  journey: string | null;
  programId: string | null;
}

/**
 * Ficha del aprendiz activo de la cuenta: el vinculado a ella o, sin vínculo, el de su mismo correo
 * normalizado (`findLearnerForAccount`, D1b / L4; mismo criterio de las encuestas disponibles,
 * CU-28). `null` si la cuenta no corresponde a un aprendiz del centro activo. Requiere el `db` de
 * `withTenant` (RLS).
 */
export async function findSegmentReader(
  db: Database,
  account: { id: string; email: string },
): Promise<SegmentReader | null> {
  const learner = await findLearnerForAccount(db, account);
  if (!learner) {
    return null;
  }
  const [group] = await db
    .select()
    .from(groups)
    .where(eq(groups.id, learner.groupId))
    .limit(1);
  return {
    groupId: learner.groupId,
    journey: group?.journey ?? null,
    programId: group?.programId ?? null,
  };
}

/**
 * ¿El lector pertenece al público de los segmentos? Sin segmentos = todo el centro (como en
 * `resolveSegmentLearners`); con segmentos hace falta ser un aprendiz cuya ficha, jornada o
 * programa coincida con alguno.
 */
export function segmentsIncludeReader(
  segments: SegmentRef[],
  reader: SegmentReader | null,
): boolean {
  if (segments.length === 0) {
    return true;
  }
  if (!reader) {
    return false;
  }
  return segments.some((segment) => {
    if (segment.segmentType === 'ficha') {
      return segment.segmentValue === reader.groupId;
    }
    if (segment.segmentType === 'jornada') {
      return segment.segmentValue === reader.journey;
    }
    return segment.segmentValue === reader.programId;
  });
}
