import { useCallback, useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { listVisitors, purgeExpiredVisitors, upsertVisitor } from '../../lib/api';
import type { EquipmentVisitorRow } from '../../lib/api';
import { describeError } from '../../lib/errors';

interface Props {
  token: string;
}

export default function VisitorsPanel({ token }: Props) {
  const [visitors, setVisitors] = useState<EquipmentVisitorRow[]>([]);
  const [document, setDocument] = useState('');
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [consent, setConsent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const refresh = useCallback(async (): Promise<void> => {
    try {
      setVisitors(await listVisitors(token));
    } catch (err) {
      setError(describeError(err, 'No se pudieron cargar los visitantes.'));
    }
  }, [token]);

  useEffect(() => {
    queueMicrotask(() => void refresh());
  }, [refresh]);

  async function purge(): Promise<void> {
    setError(null);
    setNotice(null);
    try {
      const result = await purgeExpiredVisitors(token);
      setNotice(`${result.deleted} visitante(s) eliminado(s) por retención de ${result.retentionDays} días.`);
      await refresh();
    } catch (err) {
      setError(describeError(err, 'No se pudieron purgar los visitantes vencidos.'));
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    setError(null);
    setNotice(null);
    if (!consent) {
      setError('El visitante debe aceptar el aviso de privacidad.');
      return;
    }
    setBusy(true);
    try {
      await upsertVisitor(token, {
        document,
        name,
        ...(phone ? { phone } : {}),
        consentAt: new Date().toISOString(),
      });
      setNotice('Visitante registrado.');
      setDocument('');
      setName('');
      setPhone('');
      setConsent(false);
      await refresh();
    } catch (err) {
      setError(describeError(err, 'No se pudo registrar el visitante.'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="card">
      <h2>Visitantes</h2>
      {error ? <div className="banner banner--error" role="alert">{error}</div> : null}
      {notice ? <div className="banner banner--success">{notice}</div> : null}
      <form className="admin__form" onSubmit={handleSubmit} noValidate>
        <div className="field">
          <label htmlFor="visitor-document">Documento</label>
          <input id="visitor-document" value={document} onChange={(e) => setDocument(e.target.value)} required />
        </div>
        <div className="field">
          <label htmlFor="visitor-name">Nombre</label>
          <input id="visitor-name" value={name} onChange={(e) => setName(e.target.value)} required />
        </div>
        <div className="field">
          <label htmlFor="visitor-phone">Teléfono (opcional)</label>
          <input id="visitor-phone" value={phone} onChange={(e) => setPhone(e.target.value)} />
        </div>
        <label className="check-row">
          <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
          Aceptó el aviso de privacidad
        </label>
        <button className="btn btn--primary" type="submit" disabled={busy}>
          Registrar visitante
        </button>
      </form>

      <h3>Registrados ({visitors.length})</h3>
      <button className="btn btn--secondary btn--small" type="button" onClick={() => void purge()}>
        Purgar visitantes vencidos
      </button>
      <ul className="ai-documents">
        {visitors.map((visitor) => (
          <li key={visitor.id}>
            <div>
              <strong>{visitor.name}</strong>
              <span className="muted"> · {visitor.document}</span>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
