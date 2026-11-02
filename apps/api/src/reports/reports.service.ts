import { BadRequestException, Injectable } from '@nestjs/common';
import { and, eq, gte, sql } from 'drizzle-orm';
import type { AuthenticatedUser } from '../auth/auth.service';
import { DbService } from '../db/db.module';
import {
  aiChunks,
  aiDocuments,
  consents,
  groups,
  learners,
  meetings,
  notifications,
  programs,
  publications,
  surveyResponses,
  surveys,
  users,
} from '../db/schema';

export interface ReportSummary {
  generatedAt: string;
  centerId: string;
  learners: { total: number; active: number };
  groups: { total: number; active: number };
  programs: { total: number; active: number };
  users: { total: number; active: number };
  consents: { total: number; active: number };
  publications: { total: number; published: number };
  surveys: { total: number; published: number; responses: number };
  meetings: { total: number; scheduled: number; completed: number; upcoming: number };
  notifications: { total: number; sent: number; failed: number };
  ai: { documents: number; chunks: number };
}

function csvCell(value: string | number): string {
  const text = String(value);
  return /[",\n\r]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

/**
 * M5 — Informes consolidados y tablero (RF-41/RF-42). Todos los agregados salen del centro del
 * actor; no se acepta un `centerId` del cliente. El superadmin ve su centro de trabajo (el
 * regional usa el selector de centros para cambiar de ámbito en una iteración posterior).
 */
@Injectable()
export class ReportsService {
  constructor(private readonly dbService: DbService) {}

  private tenant(actor: AuthenticatedUser): string {
    if (!actor.centerId) {
      throw new BadRequestException('Tu usuario no tiene centro asignado');
    }
    return actor.centerId;
  }

  async summary(actor: AuthenticatedUser): Promise<ReportSummary> {
    const centerId = this.tenant(actor);
    return this.dbService.withTenant(centerId, async (db) => {
      const now = new Date();
      const [learnerRow] = await db
        .select({
          total: sql<number>`count(*)::int`,
          active: sql<number>`count(*) filter (where status = 'activo')::int`,
        })
        .from(learners)
        .where(eq(learners.centerId, centerId));
      const [groupRow] = await db
        .select({
          total: sql<number>`count(*)::int`,
          active: sql<number>`count(*) filter (where status = 'activa')::int`,
        })
        .from(groups)
        .where(eq(groups.centerId, centerId));
      const [programRow] = await db
        .select({
          total: sql<number>`count(*)::int`,
          active: sql<number>`count(*) filter (where status = 'activo')::int`,
        })
        .from(programs)
        .where(eq(programs.centerId, centerId));
      const [userRow] = await db
        .select({
          total: sql<number>`count(*)::int`,
          active: sql<number>`count(*) filter (where status = 'activo')::int`,
        })
        .from(users)
        .where(eq(users.centerId, centerId));
      const [consentRow] = await db
        .select({
          total: sql<number>`count(*)::int`,
          active: sql<number>`count(*) filter (where revoked_at is null)::int`,
        })
        .from(consents)
        .where(eq(consents.centerId, centerId));
      const [publicationRow] = await db
        .select({
          total: sql<number>`count(*)::int`,
          published: sql<number>`count(*) filter (where status = 'publicada')::int`,
        })
        .from(publications)
        .where(eq(publications.centerId, centerId));
      const [surveyRow] = await db
        .select({
          total: sql<number>`count(*)::int`,
          published: sql<number>`count(*) filter (where status = 'publicada')::int`,
        })
        .from(surveys)
        .where(eq(surveys.centerId, centerId));
      const [responseRow] = await db
        .select({ total: sql<number>`count(*)::int` })
        .from(surveyResponses)
        .where(eq(surveyResponses.centerId, centerId));
      const [meetingRow] = await db
        .select({
          total: sql<number>`count(*)::int`,
          scheduled: sql<number>`count(*) filter (where status = 'agendada')::int`,
          completed: sql<number>`count(*) filter (where status = 'realizada')::int`,
        })
        .from(meetings)
        .where(eq(meetings.centerId, centerId));
      const [upcomingRow] = await db
        .select({ total: sql<number>`count(*)::int` })
        .from(meetings)
        .where(
          and(
            eq(meetings.centerId, centerId),
            eq(meetings.status, 'agendada'),
            gte(meetings.startsAt, now),
          ),
        );
      const [notificationRow] = await db
        .select({
          total: sql<number>`count(*)::int`,
          sent: sql<number>`count(*) filter (where status in ('sent', 'delivered', 'read'))::int`,
          failed: sql<number>`count(*) filter (where status = 'failed')::int`,
        })
        .from(notifications)
        .where(eq(notifications.centerId, centerId));
      const [aiDocumentRow] = await db
        .select({ total: sql<number>`count(*)::int` })
        .from(aiDocuments)
        .where(eq(aiDocuments.centerId, centerId));
      const [aiChunkRow] = await db
        .select({ total: sql<number>`count(*)::int` })
        .from(aiChunks)
        .where(eq(aiChunks.centerId, centerId));

      return {
        generatedAt: new Date().toISOString(),
        centerId,
        learners: { total: learnerRow?.total ?? 0, active: learnerRow?.active ?? 0 },
        groups: { total: groupRow?.total ?? 0, active: groupRow?.active ?? 0 },
        programs: { total: programRow?.total ?? 0, active: programRow?.active ?? 0 },
        users: { total: userRow?.total ?? 0, active: userRow?.active ?? 0 },
        consents: { total: consentRow?.total ?? 0, active: consentRow?.active ?? 0 },
        publications: {
          total: publicationRow?.total ?? 0,
          published: publicationRow?.published ?? 0,
        },
        surveys: {
          total: surveyRow?.total ?? 0,
          published: surveyRow?.published ?? 0,
          responses: responseRow?.total ?? 0,
        },
        meetings: {
          total: meetingRow?.total ?? 0,
          scheduled: meetingRow?.scheduled ?? 0,
          completed: meetingRow?.completed ?? 0,
          upcoming: upcomingRow?.total ?? 0,
        },
        notifications: {
          total: notificationRow?.total ?? 0,
          sent: notificationRow?.sent ?? 0,
          failed: notificationRow?.failed ?? 0,
        },
        ai: {
          documents: aiDocumentRow?.total ?? 0,
          chunks: aiChunkRow?.total ?? 0,
        },
      };
    });
  }

  async exportCsv(actor: AuthenticatedUser) {
    const data = await this.summary(actor);
    const rows: [string, string | number][] = [
      ['Centro', data.centerId],
      ['Generado', data.generatedAt],
      ['Aprendices', data.learners.total],
      ['Aprendices activos', data.learners.active],
      ['Fichas', data.groups.total],
      ['Fichas activas', data.groups.active],
      ['Programas', data.programs.total],
      ['Programas activos', data.programs.active],
      ['Usuarios', data.users.total],
      ['Usuarios activos', data.users.active],
      ['Consentimientos', data.consents.total],
      ['Consentimientos vigentes', data.consents.active],
      ['Publicaciones', data.publications.total],
      ['Publicaciones publicadas', data.publications.published],
      ['Encuestas', data.surveys.total],
      ['Encuestas publicadas', data.surveys.published],
      ['Respuestas de encuestas', data.surveys.responses],
      ['Reuniones', data.meetings.total],
      ['Reuniones agendadas', data.meetings.scheduled],
      ['Reuniones realizadas', data.meetings.completed],
      ['Reuniones próximas', data.meetings.upcoming],
      ['Notificaciones', data.notifications.total],
      ['Notificaciones enviadas', data.notifications.sent],
      ['Notificaciones fallidas', data.notifications.failed],
      ['Documentos IA', data.ai.documents],
      ['Fragmentos IA', data.ai.chunks],
    ];
    const csv = [
      'Indicador,Valor',
      ...rows.map(([label, value]) => `${csvCell(label)},${csvCell(value)}`),
    ].join('\n');
    return { filename: `informe-${data.centerId.slice(0, 8)}.csv`, csv: `\uFEFF${csv}` };
  }
}
