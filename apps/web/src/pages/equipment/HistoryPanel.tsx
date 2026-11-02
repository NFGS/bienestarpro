import { useState } from 'react';
import type { FormEvent } from 'react';
import {
  downloadEquipmentReport,
  listEquipmentHistory,
} from '../../lib/api';
import type { EquipmentVisitRow } from '../../lib/api';
import { describeError } from '../../lib/errors';

interface Props {
  token: string;
}

export default function HistoryPanel({ token }: Props) {
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [status, setStatus] = useState('');
  const [rows, setRows] = useState<EquipmentVisitRow[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  async function search(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    setError(null);
    try {
      setRows(
        await listEquipmentHistory(token, {
          ...(from ? { from } : {}),
          ...(to ? { to } : {}),
          ...(status ? { status } : {}),
        }),
      );
    } catch (err) {
      setError(describeError(err, 'No se pudo consultar el historial.'));
    }
  }

  async function exportCsv(): Promise<void> {
    setError(null);
    setNotice(null);
    try {
      await downloadEquipmentReport(token, from || undefined, to || undefined);
      setNotice('Reporte CSV descargado.');
    } catch (err) {
      setError(describeError(err, 'No se pudo exportar el reporte.'));
    }
  }

  return (
    <section className="card">
      <h2>Historial y reportes</h2>
      {error ? <div className="banner banner--error" role="alert">{error}</div> : null}
      {notice ? <div className="banner banner--success">{notice}</div> : null}
      <form className="admin__form" onSubmit={search}>
        <div className="field">
          <label htmlFor="history-from">Desde</label>
          <input id="history-from" type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
        </div>
        <div className="field">
          <label htmlFor="history-to">Hasta</label>
          <input id="history-to" type="date" value={to} onChange={(e) => setTo(e.target.value)} />
        </div>
        <div className="field">
          <label htmlFor="history-status">Estado</label>
          <select id="history-status" value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="">Todos</option>
            <option value="abierto">Dentro</option>
            <option value="cerrado">Cerrados</option>
            <option value="anomalia">Anomalías</option>
          </select>
        </div>
        <button className="btn btn--secondary" type="submit">Consultar</button>
        <button className="btn btn--secondary" type="button" onClick={() => void exportCsv()}>
          Exportar CSV
        </button>
      </form>
      {rows.length === 0 ? <p className="muted">Sin resultados.</p> : (
        <ul className="ai-documents">
          {rows.map((row) => (
            <li key={row.visit.id}>
              <div>
                <strong>{row.equipmentCode} · {row.serial ?? 'sin serial'}</strong>
                <span className="muted">
                  {' '}· {row.visit.ownerName} · {new Date(row.visit.enteredAt).toLocaleString('es-CO')}
                  {row.visit.exitedAt ? ' · salió' : ' · dentro'}
                  {row.visit.anomaly ? ' · anomalía' : ''}
                </span>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
