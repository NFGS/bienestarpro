import { useEffect, useRef, useState } from 'react';
import Banner from '../components/Banner';
import { listCenters } from '../lib/api';
import type { CenterRow } from '../lib/api';
import { describeError } from '../lib/errors';
import CenterForm from './centers/CenterForm';
import CenterModulesPanel from './centers/CenterModulesPanel';

const LOAD_ERROR =
  'No pudimos cargar los centros. Revisa la conexión e intenta de nuevo.';

type Mode =
  | { kind: 'list' }
  | { kind: 'create' }
  | { kind: 'edit'; center: CenterRow }
  | { kind: 'modules'; center: CenterRow };

interface Loaded {
  /** Intento de carga que terminó; `null` mientras no haya terminado ninguno. */
  attempt: number | null;
  centers: CenterRow[];
  error: string | null;
}

interface Props {
  token: string;
  onBack: () => void;
}

function sortByName(centers: CenterRow[]): CenterRow[] {
  return [...centers].sort((a, b) => a.name.localeCompare(b.name, 'es'));
}

/**
 * Centros de la regional (RF-03, ADR-0019): solo el superadmin. Lista, alta y edición de
 * centros, y por cada centro el panel «Módulos». Cada estado de la página es una pantalla con
 * una sola acción principal: «Nuevo centro» en la lista, «Crear centro» o «Guardar cambios» en
 * el formulario, y los interruptores en el panel de módulos.
 */
export default function CentersPage({ token, onBack }: Props) {
  const [mode, setMode] = useState<Mode>({ kind: 'list' });
  const [attempt, setAttempt] = useState(0);
  const [loaded, setLoaded] = useState<Loaded>({
    attempt: null,
    centers: [],
    error: null,
  });
  const [notice, setNotice] = useState<string | null>(null);

  const headingRef = useRef<HTMLHeadingElement | null>(null);
  const previousKind = useRef(mode.kind);

  const loading = loaded.attempt !== attempt;

  useEffect(() => {
    let active = true;
    listCenters(token).then(
      (rows) => {
        if (active) {
          setLoaded({ attempt, centers: sortByName(rows), error: null });
        }
      },
      (err: unknown) => {
        if (active) {
          setLoaded({ attempt, centers: [], error: describeError(err, LOAD_ERROR) });
        }
      },
    );
    return () => {
      active = false;
    };
  }, [token, attempt]);

  // Al cambiar de pantalla dentro de la página, el foco pasa al título de la nueva.
  useEffect(() => {
    if (previousKind.current !== mode.kind) {
      previousKind.current = mode.kind;
      headingRef.current?.focus();
    }
  });

  function go(next: Mode): void {
    setNotice(null);
    setMode(next);
  }

  function handleSaved(saved: CenterRow, created: boolean): void {
    setLoaded((current) => ({
      ...current,
      centers: sortByName(
        created
          ? [...current.centers, saved]
          : current.centers.map((item) => (item.id === saved.id ? saved : item)),
      ),
    }));
    setMode({ kind: 'list' });
    setNotice(created ? `Centro creado: ${saved.name}.` : `Centro actualizado: ${saved.name}.`);
  }

  return (
    <main className="admin centers-page">
      <header className="home__header">
        <h1>Centros</h1>
        <button
          className="btn btn--secondary"
          type="button"
          onClick={mode.kind === 'list' ? onBack : () => go({ kind: 'list' })}
        >
          {mode.kind === 'list' ? 'Volver' : 'Volver a los centros'}
        </button>
      </header>

      <div role="status" aria-live="polite">
        {notice ? (
          <Banner tone="success">
            <p>{notice}</p>
          </Banner>
        ) : null}
      </div>

      {mode.kind === 'list' ? (
        <section className="card">
          <h2 ref={headingRef} tabIndex={-1}>
            {loading || loaded.error ? 'Centros' : `Centros (${loaded.centers.length})`}
          </h2>
          {loading ? (
            <p className="muted" role="status">
              Cargando centros…
            </p>
          ) : loaded.error ? (
            <Banner tone="error" role="alert">
              <p>{loaded.error}</p>
              <div className="banner__actions">
                <button
                  className="btn btn--secondary"
                  type="button"
                  onClick={() => setAttempt((current) => current + 1)}
                >
                  Reintentar
                </button>
              </div>
            </Banner>
          ) : (
            <>
              <button
                className="btn btn--primary"
                type="button"
                onClick={() => go({ kind: 'create' })}
              >
                Nuevo centro
              </button>
              {loaded.centers.length === 0 ? (
                <p className="muted">
                  Aún no hay centros registrados. Crea el primero con «Nuevo centro».
                </p>
              ) : (
                <ul className="admin__list centers-list">
                  {loaded.centers.map((center) => (
                    <li key={center.id} className="admin__row">
                      <div className="admin__info">
                        <strong>{center.name}</strong>
                        <span className="muted">Región: {center.region}</span>
                        <span className="admin__chips">
                          {center.code ? (
                            <span className="chip">Código {center.code}</span>
                          ) : (
                            <span className="chip chip--warn">Sin código</span>
                          )}
                        </span>
                      </div>
                      <div className="admin__actions">
                        <button
                          className="btn btn--secondary"
                          type="button"
                          onClick={() => go({ kind: 'modules', center })}
                        >
                          Módulos{' '}
                          <span className="visually-hidden">de {center.name}</span>
                        </button>
                        <button
                          className="btn btn--secondary"
                          type="button"
                          onClick={() => go({ kind: 'edit', center })}
                        >
                          Editar{' '}
                          <span className="visually-hidden">{center.name}</span>
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </>
          )}
        </section>
      ) : null}

      {mode.kind === 'create' ? (
        <section className="card">
          <h2 ref={headingRef} tabIndex={-1}>
            Nuevo centro
          </h2>
          <CenterForm
            token={token}
            onSaved={(saved) => handleSaved(saved, true)}
            onCancel={() => go({ kind: 'list' })}
          />
        </section>
      ) : null}

      {mode.kind === 'edit' ? (
        <section className="card">
          <h2 ref={headingRef} tabIndex={-1}>
            Editar centro
          </h2>
          <CenterForm
            key={mode.center.id}
            token={token}
            center={mode.center}
            onSaved={(saved) => handleSaved(saved, false)}
            onCancel={() => go({ kind: 'list' })}
          />
        </section>
      ) : null}

      {mode.kind === 'modules' ? (
        <section className="card">
          <h2 ref={headingRef} tabIndex={-1}>
            Módulos de {mode.center.name}
          </h2>
          <CenterModulesPanel key={mode.center.id} token={token} center={mode.center} />
        </section>
      ) : null}
    </main>
  );
}
