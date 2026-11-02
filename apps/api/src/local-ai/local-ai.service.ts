import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { createHash } from 'node:crypto';
import { and, asc, cosineDistance, eq, inArray, sql } from 'drizzle-orm';
import { AuditService } from '../audit/audit.service';
import type { AuthenticatedUser } from '../auth/auth.service';
import { isUniqueViolation } from '../db/db-errors';
import { DbService } from '../db/db.module';
import { aiChunks, aiDocuments } from '../db/schema';
import { AiSidecarClient } from './ai-sidecar.client';
import type { SidecarContextItem } from './ai-sidecar.client';
import type {
  ClassifyAiDto,
  CreateAiDocumentDto,
  QueryAiDto,
  ReindexAiDocumentDto,
} from './dto/local-ai.dto';

/** Máximo de candidatos por ranking antes de fusionar (igual que el banco de evaluación). */
const CANDIDATES = 30;
const RRF_K = 60;
const TOP_CONTEXT = 4;
const EMBED_BATCH = 16;

/**
 * Fusiona dos rankings por Reciprocal Rank Fusion. Se conserva el orden de los IDs con mejor
 * puntaje; los empates se resuelven por la mejor posición y luego por orden léxico.
 */
export function fuseRankings(
  lexical: readonly string[],
  dense: readonly string[],
): string[] {
  const score = new Map<string, number>();
  const best = new Map<string, number>();
  const add = (ids: readonly string[]): void => {
    ids.forEach((id, index) => {
      const position = index + 1;
      score.set(id, (score.get(id) ?? 0) + 1 / (RRF_K + position));
      best.set(id, Math.min(best.get(id) ?? position, position));
    });
  };
  add(lexical);
  add(dense);
  return [...score.keys()].sort((a, b) => {
    const byScore = (score.get(b) ?? 0) - (score.get(a) ?? 0);
    if (byScore !== 0) return byScore;
    const byPosition = (best.get(a) ?? 0) - (best.get(b) ?? 0);
    return byPosition !== 0 ? byPosition : a.localeCompare(b);
  });
}

function checksum(text: string): string {
  return createHash('sha256').update(text).digest('hex');
}

/**
 * Guardia mínima de privacidad (RF-46): no se indexa texto con correos o teléfonos
 * evidentes. No sustituye la revisión humana ni un detector de nombres; el responsable
 * de la base documental sigue siendo quien decide qué se carga.
 */
function containsPersonalData(text: string): boolean {
  return (
    /\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/i.test(text) ||
    /(?:\+?57[\s-]?)?(?:3\d{2}|60\d)[\s-]?\d{3}[\s-]?\d{4}\b/.test(text) ||
    /(?:documento|c[eé]dula|identificaci[oó]n|contacto)\D{0,20}\d{6,12}/i.test(text)
  );
}

@Injectable()
export class LocalAiService {
  constructor(
    private readonly dbService: DbService,
    private readonly sidecar: AiSidecarClient,
    private readonly audit: AuditService,
  ) {}

  private tenant(actor: AuthenticatedUser): string {
    if (!actor.centerId) {
      throw new BadRequestException('Tu usuario no tiene centro asignado');
    }
    return actor.centerId;
  }

  async listDocuments(actor: AuthenticatedUser) {
    const centerId = this.tenant(actor);
    return this.dbService.withTenant(centerId, async (db) => {
      const documents = await db
        .select()
        .from(aiDocuments)
        .where(eq(aiDocuments.centerId, centerId))
        .orderBy(sql`${aiDocuments.createdAt} desc`);
      if (documents.length === 0) {
        return [];
      }
      const counts = await db
        .select({
          documentId: aiChunks.documentId,
          total: sql<number>`count(*)::int`,
        })
        .from(aiChunks)
        .where(
          inArray(
            aiChunks.documentId,
            documents.map((document) => document.id),
          ),
        )
        .groupBy(aiChunks.documentId);
      return documents.map((document) => ({
        id: document.id,
        title: document.title,
        sourceName: document.sourceName,
        sourceType: document.sourceType,
        sizeBytes: document.sizeBytes,
        version: document.version,
        createdAt: document.createdAt,
        updatedAt: document.updatedAt,
        chunks:
          counts.find((count) => count.documentId === document.id)?.total ?? 0,
      }));
    });
  }

  async createDocument(dto: CreateAiDocumentDto, actor: AuthenticatedUser) {
    const centerId = this.tenant(actor);
    let text = (dto.content ?? '').trim();
    if (dto.fileBase64 && dto.fileName) {
      const extracted = await this.sidecar.extract(dto.fileName, dto.fileBase64);
      text = extracted.text;
    } else if (dto.sourceType === 'html' && text !== '') {
      const extracted = await this.sidecar.extract(
        `${dto.title}.html`,
        Buffer.from(text, 'utf8').toString('base64'),
      );
      text = extracted.text;
    }
    if (text.length < 10) {
      throw new BadRequestException(
        'El documento no contiene texto suficiente para indexar. Adjunta un archivo o pega su contenido.',
      );
    }
    if (containsPersonalData(text)) {
      throw new BadRequestException(
        'El documento contiene datos personales (correos o teléfonos): retíralos antes de indexarlo en la base local.',
      );
    }
    const hash = checksum(text);

    const existing = await this.dbService.withTenant(centerId, async (db) => {
      const [row] = await db
        .select({ id: aiDocuments.id })
        .from(aiDocuments)
        .where(
          and(
            eq(aiDocuments.centerId, centerId),
            eq(aiDocuments.checksum, hash),
          ),
        )
        .limit(1);
      return row;
    });
    if (existing) {
      throw new ConflictException('Ese documento ya está indexado en tu centro.');
    }

    const { chunks, tokens } = await this.sidecar.chunks(text);
    if (chunks.length === 0) {
      throw new BadRequestException('No se generaron fragmentos para el documento.');
    }
    const vectors: number[][] = [];
    for (let start = 0; start < chunks.length; start += EMBED_BATCH) {
      const batch = chunks.slice(start, start + EMBED_BATCH);
      const result = await this.sidecar.embeddings(batch);
      if (result.vectors.length !== batch.length) {
        throw new BadRequestException('El servicio de IA devolvió un número inesperado de vectores.');
      }
      vectors.push(...result.vectors);
    }

    let created: typeof aiDocuments.$inferSelect | undefined;
    try {
      created = await this.dbService.withTenant(centerId, async (db) => {
        const [document] = await db
          .insert(aiDocuments)
          .values({
            centerId,
            title: dto.title.trim(),
            sourceName: dto.sourceName?.trim() ?? null,
            sourceType: dto.sourceType,
            checksum: hash,
            sizeBytes: Buffer.byteLength(text, 'utf8'),
            version: 1,
            createdBy: actor.id,
          })
          .returning();
        if (!document) {
          throw new BadRequestException('No se pudo guardar el documento.');
        }
        await db.insert(aiChunks).values(
          chunks.map((chunk, position) => ({
            centerId,
            documentId: document.id,
            position,
            content: chunk,
            tokens: tokens[position] ?? Math.max(1, Math.floor(chunk.length / 4)),
            embedding: vectors[position] ?? [],
          })),
        );
        return document;
      });
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new ConflictException('Ese documento ya está indexado en tu centro.');
      }
      throw error;
    }

    await this.audit.record({
      action: 'ai.document_indexed',
      entity: 'ai_document',
      entityId: created?.id ?? null,
      actorId: actor.id,
      actorEmail: actor.email,
      centerId,
      detail: {
        sourceType: dto.sourceType,
        chunks: chunks.length,
      },
    });
    return {
      id: created?.id,
      title: created?.title,
      sourceType: created?.sourceType,
      chunks: chunks.length,
    };
  }

  /**
   * Reindexa un documento existente y sube su versión. Sin texto ni archivo nuevo se
   * reconstruye desde los fragmentos guardados, útil tras cambiar el modelo de embeddings
   * o la política de fragmentación.
   */
  async reindexDocument(
    id: string,
    dto: ReindexAiDocumentDto,
    actor: AuthenticatedUser,
  ) {
    const centerId = this.tenant(actor);
    const current = await this.dbService.withTenant(centerId, async (db) => {
      const [document] = await db
        .select()
        .from(aiDocuments)
        .where(and(eq(aiDocuments.id, id), eq(aiDocuments.centerId, centerId)))
        .limit(1);
      if (!document) return null;
      const previous = await db
        .select({ content: aiChunks.content })
        .from(aiChunks)
        .where(eq(aiChunks.documentId, id))
        .orderBy(asc(aiChunks.position));
      return { document, previous };
    });
    if (!current) {
      throw new NotFoundException('Documento no encontrado');
    }

    let text = (dto.content ?? '').trim();
    if (dto.fileBase64 && dto.fileName) {
      text = (await this.sidecar.extract(dto.fileName, dto.fileBase64)).text;
    }
    if (text.length === 0) {
      text = current.previous.map((chunk) => chunk.content).join('\n\n').trim();
    }
    if (text.length < 10) {
      throw new BadRequestException(
        'El documento no contiene texto suficiente para reindexar.',
      );
    }
    if (containsPersonalData(text)) {
      throw new BadRequestException(
        'El documento contiene datos personales (correos o teléfonos): retíralos antes de indexarlo.',
      );
    }
    const hash = checksum(text);
    const duplicate = await this.dbService.withTenant(centerId, async (db) => {
      const [row] = await db
        .select({ id: aiDocuments.id })
        .from(aiDocuments)
        .where(and(eq(aiDocuments.centerId, centerId), eq(aiDocuments.checksum, hash)))
        .limit(1);
      return row;
    });
    if (duplicate && duplicate.id !== id) {
      throw new ConflictException('Ese contenido ya está indexado en otro documento.');
    }

    const { chunks, tokens } = await this.sidecar.chunks(text);
    if (chunks.length === 0) {
      throw new BadRequestException('No se generaron fragmentos para el documento.');
    }
    const vectors: number[][] = [];
    for (let start = 0; start < chunks.length; start += EMBED_BATCH) {
      const batch = chunks.slice(start, start + EMBED_BATCH);
      const result = await this.sidecar.embeddings(batch);
      vectors.push(...result.vectors);
    }

    const updated = await this.dbService.withTenant(centerId, async (db) => {
      await db.delete(aiChunks).where(eq(aiChunks.documentId, id));
      const [document] = await db
        .update(aiDocuments)
        .set({
          checksum: hash,
          sizeBytes: Buffer.byteLength(text, 'utf8'),
          version: sql`${aiDocuments.version} + 1`,
          updatedAt: new Date(),
        })
        .where(and(eq(aiDocuments.id, id), eq(aiDocuments.centerId, centerId)))
        .returning();
      if (!document) {
        throw new NotFoundException('Documento no encontrado');
      }
      await db.insert(aiChunks).values(
        chunks.map((chunk, position) => ({
          centerId,
          documentId: id,
          position,
          content: chunk,
          tokens: tokens[position] ?? Math.max(1, Math.floor(chunk.length / 4)),
          embedding: vectors[position] ?? [],
        })),
      );
      return document;
    });

    await this.audit.record({
      action: 'ai.document_reindexed',
      entity: 'ai_document',
      entityId: id,
      actorId: actor.id,
      actorEmail: actor.email,
      centerId,
      detail: { version: updated.version, chunks: chunks.length },
    });
    return {
      id: updated.id,
      title: updated.title,
      version: updated.version,
      chunks: chunks.length,
    };
  }

  async removeDocument(id: string, actor: AuthenticatedUser) {
    const centerId = this.tenant(actor);
    const deleted = await this.dbService.withTenant(centerId, async (db) => {
      const [row] = await db
        .delete(aiDocuments)
        .where(and(eq(aiDocuments.id, id), eq(aiDocuments.centerId, centerId)))
        .returning({ id: aiDocuments.id });
      return row;
    });
    if (!deleted) {
      throw new NotFoundException('Documento no encontrado');
    }
    await this.audit.record({
      action: 'ai.document_deleted',
      entity: 'ai_document',
      entityId: id,
      actorId: actor.id,
      actorEmail: actor.email,
      centerId,
    });
    return { ok: true };
  }

  /**
   * Recuperación híbrida: BM25/tsvector + coseno pgvector + RRF. Devuelve los 4 mejores
   * fragmentos con su fuente y deja que el sidecar redacte la respuesta con citas.
   */
  async query(dto: QueryAiDto, actor: AuthenticatedUser) {
    const centerId = this.tenant(actor);
    const question = dto.question.trim();
    const documentCount = await this.dbService.withTenant(centerId, async (db) => {
      const [row] = await db
        .select({ total: sql<number>`count(*)::int` })
        .from(aiDocuments)
        .where(eq(aiDocuments.centerId, centerId));
      return row?.total ?? 0;
    });
    if (documentCount === 0) {
      return {
        answer: 'NO ENCONTRADO',
        found: false,
        citations: [],
        model: null,
      };
    }

    const { vectors } = await this.sidecar.embeddings([question], true);
    const vector = vectors[0];
    if (!vector || vector.length === 0) {
      throw new BadRequestException('El servicio de IA no generó el vector de la pregunta.');
    }

    const { lexical, dense } = await this.dbService.withTenant(centerId, async (db) => {
      const lexicalRows = await db
        .select({
          id: aiChunks.id,
          rank: sql<number>`ts_rank_cd(search, websearch_to_tsquery('spanish', ${question}))`,
        })
        .from(aiChunks)
        .where(
          sql`${aiChunks.centerId} = ${centerId}
              and search @@ websearch_to_tsquery('spanish', ${question})`,
        )
        .orderBy(
          sql`ts_rank_cd(search, websearch_to_tsquery('spanish', ${question})) desc`,
        )
        .limit(CANDIDATES);
      const distance = cosineDistance(aiChunks.embedding, vector);
      const denseRows = await db
        .select({ id: aiChunks.id, distance })
        .from(aiChunks)
        .where(eq(aiChunks.centerId, centerId))
        .orderBy(distance)
        .limit(CANDIDATES);
      return {
        lexical: lexicalRows.map((row) => row.id),
        dense: denseRows.map((row) => row.id),
      };
    });

    const fused = fuseRankings(lexical, dense).slice(0, TOP_CONTEXT);
    if (fused.length === 0) {
      return { answer: 'NO ENCONTRADO', found: false, citations: [], model: null };
    }

    const rows = await this.dbService.withTenant(centerId, async (db) =>
      db
        .select({
          chunkId: aiChunks.id,
          text: aiChunks.content,
          position: aiChunks.position,
          documentId: aiDocuments.id,
          title: aiDocuments.title,
        })
        .from(aiChunks)
        .innerJoin(aiDocuments, eq(aiDocuments.id, aiChunks.documentId))
        .where(
          and(
            eq(aiChunks.centerId, centerId),
            inArray(aiChunks.id, fused),
          ),
        ),
    );
    const byId = new Map(rows.map((row) => [row.chunkId, row]));
    const context: SidecarContextItem[] = fused
      .map((id) => byId.get(id))
      .filter((row): row is NonNullable<typeof row> => row !== undefined)
      .map((row) => ({
        id: row.chunkId,
        text: row.text,
        document: row.title,
        unit: `fragmento ${row.position + 1}`,
      }));

    const generated = await this.sidecar.generate(question, context);
    const citations = generated.found
      ? generated.citations
          .map((number) => {
            const item = context[number - 1];
            if (!item) return null;
            const row = byId.get(item.id);
            return row
              ? {
                  number,
                  documentId: row.documentId,
                  title: row.title,
                  fragment: item.text,
                  unit: item.unit ?? null,
                }
              : null;
          })
          .filter((item): item is NonNullable<typeof item> => item !== null)
      : [];

    await this.audit.record({
      action: 'ai.query',
      entity: 'ai_query',
      actorId: actor.id,
      actorEmail: actor.email,
      centerId,
      detail: {
        found: generated.found,
        chunks: context.length,
        citations: citations.length,
        documents: [...new Set(context.map((item) => item.document))],
      },
    });

    return {
      answer: generated.answer,
      found: generated.found,
      citations,
      model: process.env.AI_MODEL ?? 'qwen3.5:2b',
    };
  }

  async classify(dto: ClassifyAiDto, actor: AuthenticatedUser) {
    const centerId = this.tenant(actor);
    const result = await this.sidecar.classify(dto.text.trim());
    await this.audit.record({
      action: 'ai.classified',
      entity: 'ai_classification',
      actorId: actor.id,
      actorEmail: actor.email,
      centerId,
      detail: { tema: result.tema, tono: result.tono, valido: result.valido },
    });
    return result;
  }
}
