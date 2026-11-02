import {
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';

export interface SidecarContextItem {
  id: string;
  text: string;
  document: string;
  unit?: string;
}

export interface SidecarGeneration {
  answer: string;
  citations: number[];
  found: boolean;
}

export interface SidecarClassification {
  tema: string | null;
  tono: string | null;
  valido: boolean;
}

export interface SidecarChunks {
  chunks: string[];
  tokens: number[];
}

export interface SidecarExtract {
  text: string;
  source_type: string;
}

/**
 * Cliente HTTP del sidecar Python (FastAPI + Ollama local). El sidecar es la única pieza que
 * habla con el modelo: la API de Nest solo orquesta permisos, base de datos y auditoría.
 *
 * `AI_SIDECAR_URL` permite moverlo a otro puerto; por defecto es loopback. Si el sidecar no
 * responde, la API devuelve 503 con un mensaje claro (nunca el error interno de Ollama).
 */
@Injectable()
export class AiSidecarClient {
  private readonly logger = new Logger(AiSidecarClient.name);
  private readonly baseUrl = (
    process.env.AI_SIDECAR_URL ?? 'http://127.0.0.1:3002'
  ).replace(/\/$/, '');
  private readonly timeoutMs = Number(process.env.AI_TIMEOUT_MS ?? 300_000);

  private async post<T>(path: string, body: unknown): Promise<T> {
    let response: Response;
    try {
      response = await fetch(`${this.baseUrl}${path}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(this.timeoutMs),
      });
    } catch (error) {
      this.logger.error(
        `No se pudo contactar al sidecar de IA (${path}): ${
          error instanceof Error ? error.name : 'error'
        }`,
      );
      throw new ServiceUnavailableException(
        'La IA Local no está disponible en este momento. Verifica que el servicio de IA esté encendido.',
      );
    }
    if (!response.ok) {
      this.logger.error(`El sidecar de IA respondió ${response.status} en ${path}.`);
      throw new ServiceUnavailableException(
        'La IA Local no pudo completar la operación. Intenta de nuevo en unos segundos.',
      );
    }
    return (await response.json()) as T;
  }

  embeddings(texts: string[], query = false): Promise<{ vectors: number[][] }> {
    return this.post('/embeddings', { texts, query });
  }

  chunks(text: string): Promise<SidecarChunks> {
    return this.post('/chunks', { text });
  }

  generate(
    question: string,
    context: SidecarContextItem[],
  ): Promise<SidecarGeneration> {
    return this.post('/rag/generate', { question, context });
  }

  classify(text: string): Promise<SidecarClassification> {
    return this.post('/classify', { text });
  }

  extract(filename: string, contentBase64: string): Promise<SidecarExtract> {
    return this.post('/extract', { filename, content_base64: contentBase64 });
  }
}
