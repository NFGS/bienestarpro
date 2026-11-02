import { useEffect, useState } from 'react';
import {
  downloadReportExport,
  getReportComparison,
  getReportSummary,
} from '../lib/api';
import type { ReportComparison, ReportSummary } from '../lib/api';
import { describeError } from '../lib/errors';

interface Props {
  token: string;
  onBack: () => void;
}

function Card({
  title,
  value,
  detail,
}: {
  title: string;
  value: number | string;
  detail?: string;
}) {
  return (
    <article className="card report-card">
      <span className="muted">{title}</span>
      <strong className="report-card__value">{value}</strong>
      {detail ? <span className="muted">{detail}</span> : null}
    </article>
  );
}

/** M5 / RF-41 y RF-42: tablero consolidado del centro y exportación para el informe. */
export default function ReportsPage({ token, onBack }: Props) {
  const [data, setData] = useState<ReportSummary | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [comparison, setComparison] = useState<ReportComparison | null>(null);

  useEffect(() => {
    let active = true;
    getReportSummary(token)
      .then((summary) => {
        if (active) setData(summary);
      })
      .catch((err: unknown) => {
        if (active) {
          setError(describeError(err, 'No se pudo cargar el tablero de informes.'));
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [token]);

  async function handleExport(format: 'csv' | 'xlsx' | 'pdf'): Promise<void> {
    setError(null);
    setNotice(null);
    try {
      await downloadReportExport(token, format);
      setNotice(`Informe ${format.toUpperCase()} descargado.`);
    } catch (err) {
      setError(describeError(err, 'No se pudo exportar el informe.'));
    }
  }

  async function handleCompare(): Promise<void> {
    setError(null);
    setNotice(null);
    try {
      setComparison(await getReportComparison(token, from, to));
    } catch (err) {
      setError(describeError(err, 'No se pudo comparar el periodo.'));
    }
  }

  return (
    <main className="admin">
      <header className="home__header">
        <h1>Informes</h1>
        <div className="home__actions">
          <button className="btn btn--secondary" type="button" onClick={() => void handleExport('csv')}>
            CSV
          </button>
          <button className="btn btn--secondary" type="button" onClick={() => void handleExport('xlsx')}>
            Excel
          </button>
          <button className="btn btn--secondary" type="button" onClick={() => void handleExport('pdf')}>
            PDF
          </button>
          <button className="btn btn--secondary" type="button" onClick={onBack}>
            Volver
          </button>
        </div>
      </header>

      {error ? (
        <div className="banner banner--error" role="alert">
          {error}
        </div>
      ) : null}
      {notice ? <div className="banner banner--success">{notice}</div> : null}

      {loading ? (
        <p role="status">Cargando el consolidado…</p>
      ) : data ? (
        <>
          <p className="muted">
            Consolidado del centro al{' '}
            {new Date(data.generatedAt).toLocaleString('es-CO')}. Los datos se calculan
            dentro del centro y no incluyen otros centros.
          </p>

          <section aria-labelledby="report-community">
            <h2 id="report-community">Comunidad educativa</h2>
            <div className="report-grid">
              <Card title="Aprendices" value={data.learners.total} detail={`${data.learners.active} activos`} />
              <Card title="Fichas" value={data.groups.total} detail={`${data.groups.active} activas`} />
              <Card title="Programas" value={data.programs.total} detail={`${data.programs.active} activos`} />
              <Card title="Usuarios" value={data.users.total} detail={`${data.users.active} activos`} />
              <Card title="Consentimientos" value={data.consents.total} detail={`${data.consents.active} vigentes`} />
            </div>
          </section>

          <section aria-labelledby="report-communication">
            <h2 id="report-communication">Comunicación y participación</h2>
            <div className="report-grid">
              <Card title="Publicaciones" value={data.publications.total} detail={`${data.publications.published} publicadas`} />
              <Card title="Encuestas" value={data.surveys.total} detail={`${data.surveys.published} publicadas`} />
              <Card title="Respuestas" value={data.surveys.responses} />
              <Card title="Notificaciones" value={data.notifications.total} detail={`${data.notifications.sent} enviadas · ${data.notifications.failed} fallidas`} />
            </div>
          </section>

          <section aria-labelledby="report-comparison">
            <h2 id="report-comparison">Comparar periodos</h2>
            <div className="admin__form">
              <div className="field">
                <label htmlFor="report-from">Desde</label>
                <input id="report-from" type="date" value={from} onChange={(event) => setFrom(event.target.value)} />
              </div>
              <div className="field">
                <label htmlFor="report-to">Hasta</label>
                <input id="report-to" type="date" value={to} onChange={(event) => setTo(event.target.value)} />
              </div>
              <button className="btn btn--secondary" type="button" onClick={() => void handleCompare()}>
                Comparar
              </button>
            </div>
            {comparison ? (
              <div className="card">
                <p className="muted">
                  {comparison.from} a {comparison.to} frente a {comparison.previousFrom} a{' '}
                  {comparison.previousTo}
                </p>
                <table>
                  <thead>
                    <tr>
                      <th>Indicador</th>
                      <th>Periodo</th>
                      <th>Anterior</th>
                      <th>Variación</th>
                    </tr>
                  </thead>
                  <tbody>
                    {comparison.metrics.map((metric) => (
                      <tr key={metric.key}>
                        <td>{metric.label}</td>
                        <td>{metric.current}</td>
                        <td>{metric.previous}</td>
                        <td>{metric.deltaPercent > 0 ? '+' : ''}{metric.deltaPercent}%</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : null}
          </section>

          <section aria-labelledby="report-agenda">
            <h2 id="report-agenda">Agenda y conocimiento</h2>
            <div className="report-grid">
              <Card title="Reuniones" value={data.meetings.total} detail={`${data.meetings.upcoming} próximas`} />
              <Card title="Reuniones realizadas" value={data.meetings.completed} />
              <Card title="Documentos de IA" value={data.ai.documents} />
              <Card title="Fragmentos indexados" value={data.ai.chunks} />
            </div>
          </section>
        </>
      ) : null}
    </main>
  );
}
