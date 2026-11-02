import { BadRequestException, Injectable } from '@nestjs/common';
import { and, eq, gte, lte, sql } from 'drizzle-orm';
import ExcelJS from 'exceljs';
import PDFDocument from 'pdfkit';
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
    return this.summaryForCenter(this.tenant(actor));
  }

  /** Consolidado de un centro; lo usa el tablero y el planificador programado. */
  async summaryForCenter(centerId: string): Promise<ReportSummary> {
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

  private period(fromRaw?: string, toRaw?: string) {
    const to = toRaw ? new Date(`${toRaw}T23:59:59.999Z`) : new Date();
    const from = fromRaw ? new Date(`${fromRaw}T00:00:00.000Z`) : new Date(to.getTime() - 30 * 86_400_000);
    if (Number.isNaN(from.getTime()) || Number.isNaN(to.getTime())) {
      throw new BadRequestException('Las fechas del periodo no son válidas (usa YYYY-MM-DD).');
    }
    if (from > to) {
      throw new BadRequestException('La fecha inicial no puede ser posterior a la final.');
    }
    if (to.getTime() - from.getTime() > 366 * 86_400_000) {
      throw new BadRequestException('El periodo no puede superar 366 días.');
    }
    const duration = to.getTime() - from.getTime();
    return {
      from,
      to,
      previousFrom: new Date(from.getTime() - duration),
      previousTo: new Date(from.getTime() - 1),
    };
  }

  /** Compara el periodo solicitado con el inmediatamente anterior (RF-41). */
  async comparison(actor: AuthenticatedUser, fromRaw?: string, toRaw?: string) {
    const centerId = this.tenant(actor);
    const period = this.period(fromRaw, toRaw);
    return this.dbService.withTenant(centerId, async (db) => {
      const countRange = async (
        table: typeof learners | typeof groups | typeof surveys | typeof notifications | typeof publications | typeof meetings | typeof surveyResponses,
        column: Parameters<typeof gte>[0],
        dateOnly = false,
      ): Promise<[number, number]> => {
        // `submitted_at` es `date` (sin hora): postgres-js exige una cadena ISO de fecha.
        const from = dateOnly ? period.from.toISOString().slice(0, 10) : period.from;
        const to = dateOnly ? period.to.toISOString().slice(0, 10) : period.to;
        const previousFrom = dateOnly
          ? period.previousFrom.toISOString().slice(0, 10)
          : period.previousFrom;
        const previousTo = dateOnly
          ? period.previousTo.toISOString().slice(0, 10)
          : period.previousTo;
        const current = await db
          .select({ total: sql<number>`count(*)::int` })
          .from(table)
          .where(
            and(
              sql`${table}.center_id = ${centerId}`,
              gte(column, from),
              lte(column, to),
            ),
          );
        const previous = await db
          .select({ total: sql<number>`count(*)::int` })
          .from(table)
          .where(
            and(
              sql`${table}.center_id = ${centerId}`,
              gte(column, previousFrom),
              lte(column, previousTo),
            ),
          );
        return [current[0]?.total ?? 0, previous[0]?.total ?? 0];
      };
      const [learnersPair, groupsPair, surveysPair, responsesPair, meetingsPair, publicationsPair, notificationsPair] =
        await Promise.all([
          countRange(learners, learners.createdAt),
          countRange(groups, groups.createdAt),
          countRange(surveys, surveys.createdAt),
          countRange(surveyResponses, surveyResponses.submittedAt, true),
          countRange(meetings, meetings.startsAt),
          countRange(publications, publications.publishedAt),
          countRange(notifications, notifications.createdAt),
        ]);
      const metric = (key: string, label: string, [current, previous]: [number, number]) => ({
        key,
        label,
        current,
        previous,
        deltaPercent:
          previous === 0
            ? current === 0 ? 0 : 100
            : Math.round(((current - previous) / previous) * 1000) / 10,
      });
      return {
        from: period.from.toISOString().slice(0, 10),
        to: period.to.toISOString().slice(0, 10),
        previousFrom: period.previousFrom.toISOString().slice(0, 10),
        previousTo: period.previousTo.toISOString().slice(0, 10),
        metrics: [
          metric('learners', 'Aprendices creados', learnersPair),
          metric('groups', 'Fichas creadas', groupsPair),
          metric('surveys', 'Encuestas creadas', surveysPair),
          metric('responses', 'Respuestas recibidas', responsesPair),
          metric('meetings', 'Reuniones iniciadas', meetingsPair),
          metric('publications', 'Publicaciones publicadas', publicationsPair),
          metric('notifications', 'Notificaciones creadas', notificationsPair),
        ],
      };
    });
  }

  async exportXlsx(actor: AuthenticatedUser) {
    const data = await this.summary(actor);
    const workbook = new ExcelJS.Workbook();
    const sheet = workbook.addWorksheet('Resumen');
    sheet.columns = [
      { header: 'Indicador', key: 'label', width: 38 },
      { header: 'Valor', key: 'value', width: 18 },
    ];
    for (const row of this.rows(data)) {
      sheet.addRow({ label: row[0], value: row[1] });
    }
    const buffer = await workbook.xlsx.writeBuffer();
    return {
      filename: `informe-${data.centerId.slice(0, 8)}.xlsx`,
      buffer: Buffer.from(buffer),
    };
  }

  async exportPdf(actor: AuthenticatedUser) {
    const data = await this.summary(actor);
    const doc = new PDFDocument({ margin: 48, size: 'A4' });
    const chunks: Buffer[] = [];
    const done = new Promise<Buffer>((resolve, reject) => {
      doc.on('data', (chunk: Buffer) => chunks.push(chunk));
      doc.on('end', () => resolve(Buffer.concat(chunks)));
      doc.on('error', reject);
    });
    doc.fontSize(18).text('BienestarPro — Informe consolidado', { underline: true });
    doc.moveDown(0.5).fontSize(10).text(`Centro: ${data.centerId}`);
    doc.text(`Generado: ${data.generatedAt}`);
    doc.moveDown();
    for (const [label, value] of this.rows(data)) {
      doc.fontSize(10).text(`${label}: ${value}`);
    }
    doc.end();
    return { filename: `informe-${data.centerId.slice(0, 8)}.pdf`, buffer: await done };
  }

  private rows(data: ReportSummary): [string, string | number][] {
    return [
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
  }

  async exportCsv(actor: AuthenticatedUser) {
    const data = await this.summary(actor);
    const rows = this.rows(data);
    const csv = [
      'Indicador,Valor',
      ...rows.map(([label, value]) => `${csvCell(label)},${csvCell(value)}`),
    ].join('\n');
    return { filename: `informe-${data.centerId.slice(0, 8)}.csv`, csv: `\uFEFF${csv}` };
  }
}
