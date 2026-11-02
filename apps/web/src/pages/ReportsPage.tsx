import { useEffect, useState } from 'react';
import {
  downloadReportCsv,
  getReportSummary,
} from '../lib/api';
import type { ReportSummary } from '../lib/api';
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

  async function handleExport(): Promise<void> {
    setError(null);
    setNotice(null);
    try {
      await downloadReportCsv(token);
      setNotice('Informe CSV descargado.');
    } catch (err) {
      setError(describeError(err, 'No se pudo exportar el informe.'));
    }
  }

  return (
    <main className="admin">
      <header className="home__header">
        <h1>Informes</h1>
        <div className="home__actions">
          <button className="btn btn--secondary" type="button" onClick={() => void handleExport()}>
            Exportar CSV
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
