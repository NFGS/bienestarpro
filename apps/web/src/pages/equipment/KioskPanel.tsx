import { useCallback, useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import {
  kioskEntry,
  kioskExit,
  listInside,
} from '../../lib/api';
import type { EquipmentVisitRow } from '../../lib/api';
import { describeError } from '../../lib/errors';
import {
  flushEquipmentQueue,
  newClientUuid,
  queueOperation,
  queuedOperations,
} from '../../equipment/offline-queue';

interface Props {
  token: string;
}

export default function KioskPanel({ token }: Props) {
  const [inside, setInside] = useState<EquipmentVisitRow[]>([]);
  const [serial, setSerial] = useState('');
  const [ownerName, setOwnerName] = useState('');
  const [ownerDocument, setOwnerDocument] = useState('');
  const [ownerType, setOwnerType] =
    useState<'aprendiz' | 'instructor' | 'funcionario' | 'visitante'>('aprendiz');
  const [pending, setPending] = useState(0);
  const [online, setOnline] = useState(
    typeof navigator === 'undefined' ? true : navigator.onLine,
  );
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const refresh = useCallback(async (): Promise<void> => {
    try {
      setInside(await listInside(token));
      setPending((await queuedOperations()).length);
    } catch (err) {
      setError(describeError(err, 'No se pudo cargar la portería.'));
    }
  }, [token]);

  useEffect(() => {
    void refresh();
    const update = (): void => setOnline(navigator.onLine);
    const flush = (): void => {
      void flushEquipmentQueue(token).then((result) => {
        setPending(result.pending);
        if (result.sent > 0) {
          setNotice(`${result.sent} operación(es) sincronizada(s).`);
          void refresh();
        }
      });
    };
    window.addEventListener('online', update);
    window.addEventListener('online', flush);
    if (navigator.onLine) flush();
    return () => {
      window.removeEventListener('online', update);
      window.removeEventListener('online', flush);
    };
  }, [token, refresh]);

  async function handleEntry(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    setError(null);
    setNotice(null);
    setBusy(true);
    const payload = {
      serial: serial.trim(),
      ownerName: ownerName.trim(),
      ownerDocument: ownerDocument.trim(),
      ownerType,
      entryClientUuid: newClientUuid(),
    };
    try {
      if (!navigator.onLine) {
        await queueOperation({
          id: payload.entryClientUuid,
          kind: 'entry',
          createdAt: new Date().toISOString(),
          payload,
        });
        setNotice('Sin conexión: el ingreso quedó en la cola local.');
        setPending((await queuedOperations()).length);
      } else {
        await kioskEntry(token, payload);
        setNotice('Ingreso registrado.');
        await refresh();
      }
      setSerial('');
      setOwnerName('');
      setOwnerDocument('');
    } catch (err) {
      if (err instanceof TypeError) {
        await queueOperation({
          id: payload.entryClientUuid,
          kind: 'entry',
          createdAt: new Date().toISOString(),
          payload,
        });
        setNotice('Sin red: el ingreso quedó en la cola local.');
        setPending((await queuedOperations()).length);
      } else {
        setError(describeError(err, 'No se pudo registrar el ingreso.'));
      }
    } finally {
      setBusy(false);
    }
  }

  async function handleExit(row: EquipmentVisitRow): Promise<void> {
    setError(null);
    setNotice(null);
    const payload = {
      equipmentId: row.visit.equipmentId,
      ownerDocument: row.visit.ownerDocument,
      exitClientUuid: newClientUuid(),
    };
    try {
      if (!navigator.onLine) {
        await queueOperation({
          id: payload.exitClientUuid,
          kind: 'exit',
          createdAt: new Date().toISOString(),
          payload,
        });
        setNotice('Sin conexión: la salida quedó en la cola local.');
        setPending((await queuedOperations()).length);
        return;
      }
      await kioskExit(token, payload);
      setNotice('Salida registrada.');
      await refresh();
    } catch (err) {
      setError(describeError(err, 'No se pudo registrar la salida.'));
    }
  }

  return (
    <section className="card">
      <h2>Kiosco de portería</h2>
      <p className="muted">
        {online ? 'Con conexión.' : 'Sin conexión: los registros se guardan en este dispositivo.'}
        {pending > 0 ? ` ${pending} operación(es) pendiente(s) de sincronizar.` : ''}
      </p>

      {error ? <div className="banner banner--error" role="alert">{error}</div> : null}
      {notice ? <div className="banner banner--success">{notice}</div> : null}

      <form className="admin__form" onSubmit={handleEntry} noValidate>
        <div className="field">
          <label htmlFor="kiosk-serial">Serial del equipo</label>
          <input id="kiosk-serial" value={serial} onChange={(e) => setSerial(e.target.value)} required />
        </div>
        <div className="field">
          <label htmlFor="kiosk-owner">Nombre del propietario</label>
          <input id="kiosk-owner" value={ownerName} onChange={(e) => setOwnerName(e.target.value)} required />
        </div>
        <div className="field">
          <label htmlFor="kiosk-document">Documento</label>
          <input id="kiosk-document" value={ownerDocument} onChange={(e) => setOwnerDocument(e.target.value)} required />
        </div>
        <div className="field">
          <label htmlFor="kiosk-type">Tipo</label>
          <select id="kiosk-type" value={ownerType} onChange={(e) => setOwnerType(e.target.value as typeof ownerType)}>
            <option value="aprendiz">Aprendiz</option>
            <option value="instructor">Instructor</option>
            <option value="funcionario">Funcionario</option>
            <option value="visitante">Visitante</option>
          </select>
        </div>
        <button className="btn btn--primary" type="submit" disabled={busy}>
          Registrar ingreso
        </button>
      </form>

      <h3>Equipos dentro ({inside.length})</h3>
      {inside.length === 0 ? <p className="muted">No hay equipos dentro.</p> : (
        <ul className="ai-documents">
          {inside.map((row) => (
            <li key={row.visit.id}>
              <div>
                <strong>{row.equipmentCode} · {row.equipmentName}</strong>
                <span className="muted"> · {row.visit.ownerName} ({row.visit.ownerDocument})</span>
              </div>
              <button className="btn btn--secondary btn--small" type="button" onClick={() => void handleExit(row)}>
                Registrar salida
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
