import { useCallback, useEffect, useState } from 'react';
import type { ChangeEvent, FormEvent } from 'react';
import {
  classifyAi,
  createAiDocument,
  deleteAiDocument,
  listAiDocuments,
  queryAi,
} from '../lib/api';
import type {
  AiAnswer,
  AiClassification,
  AiDocumentRow,
} from '../lib/api';
import { describeError } from '../lib/errors';

interface Props {
  token: string;
  role: string;
  onBack: () => void;
}

type Tab = 'query' | 'documents' | 'classify';

const MANAGE_ROLES = ['superadmin', 'coordinacion'];

const TOPIC_LABELS: Record<string, string> = {
  permanencia: 'Permanencia',
  alimentacion_apoyos: 'Alimentación y apoyos',
  salud: 'Salud',
  convivencia: 'Convivencia',
  tramites_academicos: 'Trámites académicos',
  transporte_otros: 'Transporte u otros',
};

const TONE_LABELS: Record<string, string> = {
  neutro: 'Neutro',
  molesto: 'Molesto',
  urgente: 'Urgente',
  agradecido: 'Agradecido',
};

/** M11 / RF-43 a RF-46: consulta la base documental local con citas y clasifica mensajes. */
export default function LocalAiPage({ token, role, onBack }: Props) {
  const canManage = MANAGE_ROLES.includes(role);
  const [tab, setTab] = useState<Tab>('query');
  const [question, setQuestion] = useState('');
  const [answer, setAnswer] = useState<AiAnswer | null>(null);
  const [documents, setDocuments] = useState<AiDocumentRow[]>([]);
  const [title, setTitle] = useState('');
  const [sourceName, setSourceName] = useState('');
  const [sourceType, setSourceType] = useState<'txt' | 'md' | 'html' | 'pdf' | 'docx'>('txt');
  const [content, setContent] = useState('');
  const [fileBase64, setFileBase64] = useState<string | null>(null);
  const [fileName, setFileName] = useState<string | null>(null);
  const [messageText, setMessageText] = useState('');
  const [classification, setClassification] = useState<AiClassification | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const loadDocuments = useCallback(async (): Promise<void> => {
    if (!canManage) return;
    try {
      setDocuments(await listAiDocuments(token));
    } catch (err) {
      setError(describeError(err, 'No se pudo cargar la base documental.'));
    }
  }, [token, canManage]);

  useEffect(() => {
    if (!canManage) return;
    let active = true;
    listAiDocuments(token)
      .then((rows) => {
        if (active) setDocuments(rows);
      })
      .catch((err: unknown) => {
        if (active) setError(describeError(err, 'No se pudo cargar la base documental.'));
      });
    return () => {
      active = false;
    };
  }, [token, canManage]);

  async function handleQuery(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    setError(null);
    setNotice(null);
    setAnswer(null);
    setBusy(true);
    try {
      setAnswer(await queryAi(token, question.trim()));
    } catch (err) {
      setError(describeError(err, 'No se pudo consultar la IA Local.'));
    } finally {
      setBusy(false);
    }
  }

  async function handleCreate(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    setError(null);
    setNotice(null);
    setBusy(true);
    try {
      const created = await createAiDocument(token, {
        title: title.trim(),
        ...(sourceName.trim() ? { sourceName: sourceName.trim() } : {}),
        sourceType,
        ...(fileBase64 && fileName
          ? { fileBase64, fileName }
          : { content }),
      });
      setNotice(`«${created.title}» indexado en ${created.chunks} fragmento(s).`);
      setTitle('');
      setSourceName('');
      setContent('');
      setFileBase64(null);
      setFileName(null);
      await loadDocuments();
    } catch (err) {
      setError(describeError(err, 'No se pudo indexar el documento.'));
    } finally {
      setBusy(false);
    }
  }

  async function handleFile(event: ChangeEvent<HTMLInputElement>): Promise<void> {
    const file = event.target.files?.[0];
    if (!file) return;
    const name = file.name.toLowerCase();
    setSourceName(file.name);
    setFileName(file.name);
    if (!title) setTitle(file.name.replace(/\.[^.]+$/, ''));
    setError(null);
    if (name.endsWith('.pdf') || name.endsWith('.docx')) {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = () => reject(new Error('No se pudo leer el archivo.'));
        reader.readAsDataURL(file);
      });
      setFileBase64(dataUrl.slice(dataUrl.indexOf(',') + 1));
      setContent('');
      setSourceType(name.endsWith('.pdf') ? 'pdf' : 'docx');
      return;
    }
    if (!/\.(txt|md|html?)$/i.test(name)) {
      setError('Se aceptan TXT, Markdown, HTML, PDF o DOCX.');
      return;
    }
    setFileBase64(null);
    setSourceName(file.name);
    setSourceType(name.endsWith('.md') ? 'md' : name.endsWith('.html') || name.endsWith('.htm') ? 'html' : 'txt');
    setContent(await file.text());
  }

  async function handleDelete(id: string): Promise<void> {
    setError(null);
    setBusy(true);
    try {
      await deleteAiDocument(token, id);
      setNotice('Documento eliminado de la base local.');
      await loadDocuments();
    } catch (err) {
      setError(describeError(err, 'No se pudo eliminar el documento.'));
    } finally {
      setBusy(false);
    }
  }

  async function handleClassify(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    setError(null);
    setNotice(null);
    setClassification(null);
    setBusy(true);
    try {
      setClassification(await classifyAi(token, messageText.trim()));
    } catch (err) {
      setError(describeError(err, 'No se pudo clasificar el mensaje.'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="admin">
      <header className="home__header">
        <h1>IA Local</h1>
        <button className="btn btn--secondary" type="button" onClick={onBack}>
          Volver
        </button>
      </header>

      <div className="banner banner--info" role="note">
        Todo el procesamiento ocurre en este equipo con Ollama. Las respuestas citan el
        fragmento de la base documental del centro; una persona debe revisarlas antes de usarlas.
      </div>

      {error ? (
        <div className="banner banner--error" role="alert">
          {error}
        </div>
      ) : null}
      {notice ? <div className="banner banner--success">{notice}</div> : null}

      <nav className="ai-tabs" aria-label="Secciones de IA Local">
        <button
          className={tab === 'query' ? 'btn btn--primary' : 'btn btn--secondary'}
          type="button"
          onClick={() => setTab('query')}
        >
          Consultar
        </button>
        {canManage ? (
          <button
            className={tab === 'documents' ? 'btn btn--primary' : 'btn btn--secondary'}
            type="button"
            onClick={() => setTab('documents')}
          >
            Base documental
          </button>
        ) : null}
        {canManage ? (
          <button
            className={tab === 'classify' ? 'btn btn--primary' : 'btn btn--secondary'}
            type="button"
            onClick={() => setTab('classify')}
          >
            Clasificar mensaje
          </button>
        ) : null}
      </nav>

      {tab === 'query' ? (
        <section className="card">
          <h2>Pregunta sobre la normativa o los manuales</h2>
          <form onSubmit={handleQuery} noValidate>
            <div className="field">
              <label htmlFor="ai-question">Pregunta</label>
              <textarea
                id="ai-question"
                rows={3}
                value={question}
                onChange={(event) => setQuestion(event.target.value)}
                minLength={3}
                maxLength={2000}
                required
              />
            </div>
            <button className="btn btn--primary" type="submit" disabled={busy}>
              {busy ? 'Consultando…' : 'Consultar IA Local'}
            </button>
          </form>

          {answer ? (
            <div className="ai-answer" aria-live="polite">
              <h3>Respuesta</h3>
              <p className="ai-answer__text">{answer.answer}</p>
              {answer.found && answer.citations.length > 0 ? (
                <>
                  <h4>Fuentes citadas</h4>
                  <ol className="ai-citations">
                    {answer.citations.map((citation) => (
                      <li key={`${citation.documentId}-${citation.number}`}>
                        <strong>{citation.title}</strong>
                        {citation.unit ? ` · ${citation.unit}` : ''}
                        <p className="muted">{citation.fragment}</p>
                      </li>
                    ))}
                  </ol>
                </>
              ) : null}
              {answer.model ? (
                <p className="muted">Modelo local: {answer.model}</p>
              ) : null}
            </div>
          ) : null}
        </section>
      ) : null}

      {tab === 'documents' && canManage ? (
        <>
          <section className="card">
            <h2>Agregar documento</h2>
            <p className="muted">
              La base es del centro. Se aceptan TXT, Markdown, HTML, PDF y DOCX; el texto se extrae localmente.
            </p>
            <form onSubmit={handleCreate} noValidate>
              <div className="field">
                <label htmlFor="ai-doc-file">Archivo de texto (opcional)</label>
                <input
                  id="ai-doc-file"
                  type="file"
                  accept=".txt,.md,.html,.htm,.pdf,.docx"
                  onChange={(event) => void handleFile(event)}
                />
              </div>
              <div className="field">
                <label htmlFor="ai-doc-title">Título</label>
                <input
                  id="ai-doc-title"
                  value={title}
                  onChange={(event) => setTitle(event.target.value)}
                  minLength={3}
                  maxLength={200}
                  required
                />
              </div>
              <div className="field">
                <label htmlFor="ai-doc-source">Fuente (opcional)</label>
                <input
                  id="ai-doc-source"
                  value={sourceName}
                  onChange={(event) => setSourceName(event.target.value)}
                  maxLength={255}
                />
              </div>
              <div className="field">
                <label htmlFor="ai-doc-type">Tipo</label>
                <select
                  id="ai-doc-type"
                  value={sourceType}
                  onChange={(event) =>
                    setSourceType(
                      event.target.value as 'txt' | 'md' | 'html' | 'pdf' | 'docx',
                    )
                  }
                >
                  <option value="txt">Texto</option>
                  <option value="md">Markdown</option>
                  <option value="html">HTML</option>
                  <option value="pdf">PDF</option>
                  <option value="docx">DOCX</option>
                </select>
              </div>
              {fileBase64 && fileName ? (
                <p className="muted">
                  Archivo adjunto: <strong>{fileName}</strong>. Se extraerá en el servidor
                  local al indexar.
                </p>
              ) : (
                <div className="field">
                  <label htmlFor="ai-doc-content">Contenido</label>
                  <textarea
                    id="ai-doc-content"
                    rows={8}
                    value={content}
                    onChange={(event) => setContent(event.target.value)}
                    minLength={10}
                    maxLength={500000}
                    required
                  />
                </div>
              )}
              <button className="btn btn--primary" type="submit" disabled={busy}>
                {busy ? 'Indexando…' : 'Indexar documento'}
              </button>
            </form>
          </section>

          <section className="card">
            <h2>Documentos indexados ({documents.length})</h2>
            {documents.length === 0 ? (
              <p className="muted">Aún no hay documentos en la base local.</p>
            ) : (
              <ul className="ai-documents">
                {documents.map((document) => (
                  <li key={document.id}>
                    <div>
                      <strong>{document.title}</strong>
                      <span className="muted">
                        {' '}
                        · {document.sourceType} · v{document.version} · {document.chunks} fragmento(s)
                      </span>
                    </div>
                    <button
                      className="btn btn--secondary btn--small"
                      type="button"
                      onClick={() => void handleDelete(document.id)}
                      disabled={busy}
                    >
                      Eliminar
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </>
      ) : null}

      {tab === 'classify' && canManage ? (
        <section className="card">
          <h2>Clasificar un mensaje</h2>
          <p className="muted">
            El texto se clasifica localmente y no se guarda; solo se audita el tema y el
            tono resultantes.
          </p>
          <form onSubmit={handleClassify} noValidate>
            <div className="field">
              <label htmlFor="ai-message">Mensaje</label>
              <textarea
                id="ai-message"
                rows={5}
                value={messageText}
                onChange={(event) => setMessageText(event.target.value)}
                minLength={3}
                maxLength={8000}
                required
              />
            </div>
            <button className="btn btn--primary" type="submit" disabled={busy}>
              {busy ? 'Clasificando…' : 'Clasificar'}
            </button>
          </form>
          {classification ? (
            <div className="ai-answer" aria-live="polite">
              <h3>Resultado</h3>
              {classification.valido ? (
                <p>
                  Tema: <strong>{TOPIC_LABELS[classification.tema ?? ''] ?? classification.tema}</strong>
                  {' · '}Tono:{' '}
                  <strong>{TONE_LABELS[classification.tono ?? ''] ?? classification.tono}</strong>
                </p>
              ) : (
                <p className="banner banner--error">
                  El modelo no devolvió una clasificación válida. Intenta de nuevo.
                </p>
              )}
            </div>
          ) : null}
        </section>
      ) : null}
    </main>
  );
}
