import { eq } from 'drizzle-orm';
import type { Database } from '../db/db.module';
import { groupInstructors } from '../db/schema';

/**
 * Subconsulta con los ids de las fichas que imparte un instructor (`group_instructors`).
 * Es el mismo criterio de `DirectoryService.listGroups`: un instructor solo ve datos de
 * aprendices de sus fichas (SEG-05 / L8). Se usa con `inArray(learners.groupId, ...)` y
 * con el `db` que recibe el callback de `DbService.withTenant` (RLS por centro activo).
 */
export function taughtGroupIds(db: Database, instructorId: string) {
  return db
    .select({ id: groupInstructors.groupId })
    .from(groupInstructors)
    .where(eq(groupInstructors.instructorId, instructorId));
}
