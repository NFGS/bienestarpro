import { BadRequestException } from '@nestjs/common';
import { and, eq, inArray } from 'drizzle-orm';
import type { Database } from '../db/db.module';
import { groups, meetings, users } from '../db/schema';
import { meetingEnd } from './meeting-time';

/** Los convocados deben pertenecer al centro; `users` tiene RLS por centro (SEG-15). */
export async function validateInvitees(
  db: Database,
  centerId: string,
  invitees: { inviteeType: string; inviteeId: string }[],
): Promise<void> {
  const unique = new Set(
    invitees.map((invitee) => `${invitee.inviteeType}:${invitee.inviteeId}`),
  );
  if (unique.size !== invitees.length) {
    throw new BadRequestException('Hay convocados repetidos');
  }
  const userIds = invitees
    .filter((invitee) => invitee.inviteeType === 'usuario')
    .map((invitee) => invitee.inviteeId);
  if (userIds.length > 0) {
    const found = await db
      .select({ id: users.id })
      .from(users)
      .where(and(inArray(users.id, userIds), eq(users.centerId, centerId)));
    if (found.length !== userIds.length) {
      throw new BadRequestException('Alguno de los convocados no existe en tu centro');
    }
  }
  const groupIds = invitees
    .filter((invitee) => invitee.inviteeType === 'ficha')
    .map((invitee) => invitee.inviteeId);
  if (groupIds.length > 0) {
    const found = await db
      .select({ id: groups.id })
      .from(groups)
      .where(and(inArray(groups.id, groupIds), eq(groups.centerId, centerId)));
    if (found.length !== groupIds.length) {
      throw new BadRequestException('Alguna de las fichas convocadas no existe en tu centro');
    }
  }
}

/** Cruce no bloqueante con otra reunión del mismo organizador. */
export async function findConflicts(
  db: Database,
  organizerId: string,
  startsAt: Date,
  endsAt: Date | null,
  excludeId?: string,
): Promise<{ id: string; title: string; startsAt: Date }[]> {
  const rows = await db
    .select()
    .from(meetings)
    .where(and(eq(meetings.organizerId, organizerId), eq(meetings.status, 'agendada')));
  const end = meetingEnd(startsAt, endsAt);
  return rows
    .filter((row) => {
      if (row.id === excludeId) return false;
      const rowEnd = meetingEnd(row.startsAt, row.endsAt);
      return startsAt.getTime() < rowEnd.getTime() && row.startsAt.getTime() < end.getTime();
    })
    .map((row) => ({ id: row.id, title: row.title, startsAt: row.startsAt }));
}
