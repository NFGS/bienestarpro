import { useEffect, useRef, useState } from 'react';
import type { KeyboardEvent } from 'react';
import Banner from '../../components/Banner';
import StatusIcon from '../../components/StatusIcon';
import { ApiError, getCenterModules, setCenterModule } from '../../lib/api';
import type { CenterModule, CenterRow, ModuleKey } from '../../lib/api';
import { describeError } from '../../lib/errors';
import { useModules } from '../../modules/useModules';
import ModuleSwitch from './ModuleSwitch';

const LOAD_ERROR =
  'No pudimos cargar los módulos de este centro. Revisa la conexión e intenta de nuevo.';
const TOGGLE_ERROR =
  'No pudimos guardar el cambio. Revisa la conexión e intenta de nuevo.';

interface Props {
  token: string;
  center: CenterRow;
}

interface Loaded {
  /** Identifica la carga (centro + intento); `null` mientras no haya terminado ninguna. */
  requestId: string | null;
  modules: CenterModule[];
  error: string | null;
}

interface Outcome {
  tone: 'success' | 'error';
  text: string;
}

/** Por qué el interruptor no se puede usar; `null` si se puede. */
function blockedReason(item: CenterModule): string | null {
  if (!item.available) {
    return 'No disponible en esta instalación';
  }
  const capability = item.enabled ? item.canDisable : item.canEnable;
  return capability.allowed ? null : capability.reason;
}

function successText(
  name: string,
  enabled: boolean,
  changed: boolean,
  centerName: string,
): string {
  if (!changed) {
    return `«${name}» ya estaba ${enabled ? 'activo' : 'inactivo'} en ${centerName}.`;
  }
  return enabled
    ? `«${name}» quedó activo en ${centerName}.`
    : `«${name}» quedó inactivo en ${centerName}. Los datos se conservan.`;
}

/**
 * Módulos de un centro (ADR-0019, RF-03): los de núcleo van bloqueados; los opcionales se
 * activan o desactivan con un interruptor. Activar es inmediato; desactivar pide una
 * confirmación en línea («los datos se conservan»). Los rechazos del servidor (409) se
 * muestran con su mensaje en español y la lista se vuelve a pedir, porque la vista quedó vieja.
 */
export default function CenterModulesPanel({ token, center }: Props) {
  const { centerId: myCenterId, reload: reloadMyModules } = useModules();
  const [loaded, setLoaded] = useState<Loaded>({
    requestId: null,
    modules: [],
    error: null,
  });
  const [attempt, setAttempt] = useState(0);
  const [confirmKey, setConfirmKey] = useState<ModuleKey | null>(null);
  const [pendingKey, setPendingKey] = useState<ModuleKey | null>(null);
  const [outcome, setOutcome] = useState<Outcome | null>(null);

  const switches = useRef(new Map<ModuleKey, HTMLButtonElement>());
  const refocus = useRef<ModuleKey | null>(null);

  const requestId = `${center.id}:${attempt}`;
  const loading = loaded.requestId !== requestId;

  useEffect(() => {
    let active = true;
    getCenterModules(token, center.id).then(
      (response) => {
        if (active) {
          setLoaded({ requestId, modules: response.modules, error: null });
        }
      },
      (err: unknown) => {
        if (active) {
          setLoaded({ requestId, modules: [], error: describeError(err, LOAD_ERROR) });
        }
      },
    );
    return () => {
      active = false;
    };
  }, [token, center.id, requestId]);

  // Devuelve el foco al interruptor cuando la confirmación se cierra o se resuelve.
  useEffect(() => {
    if (refocus.current !== null) {
      switches.current.get(refocus.current)?.focus();
      refocus.current = null;
    }
  });

  function closeConfirm(moduleKey: ModuleKey): void {
    refocus.current = moduleKey;
    setConfirmKey(null);
  }

  function requestToggle(item: CenterModule): void {
    if (pendingKey !== null) {
      return;
    }
    setOutcome(null);
    if (item.enabled) {
      // Desactivar nunca se aplica con un solo clic: primero la confirmación en línea.
      // Tocar de nuevo el interruptor con la confirmación abierta la cierra.
      if (confirmKey === item.key) {
        closeConfirm(item.key);
      } else {
        setConfirmKey(item.key);
      }
      return;
    }
    setConfirmKey(null);
    void applyChange(item, true);
  }

  async function applyChange(item: CenterModule, enabled: boolean): Promise<void> {
    refocus.current = item.key;
    setConfirmKey(null);
    setPendingKey(item.key);
    setOutcome(null);
    try {
      const result = await setCenterModule(token, center.id, item.key, enabled);
      setLoaded((current) => ({ ...current, modules: result.modules, error: null }));
      setOutcome({
        tone: 'success',
        text: successText(item.name, enabled, result.changed, center.name),
      });
      if (result.changed && center.id === myCenterId) {
        // Es el centro de quien administra: su propio menú cambia.
        reloadMyModules();
      }
    } catch (err) {
      setOutcome({ tone: 'error', text: describeError(err, TOGGLE_ERROR) });
      if (err instanceof ApiError && err.status === 409) {
        // El servidor aplicó una regla que la pantalla no conocía: se pide la lista de nuevo.
        setAttempt((current) => current + 1);
      }
    } finally {
      setPendingKey(null);
    }
  }

  function handleRowKeyDown(event: KeyboardEvent<HTMLLIElement>, item: CenterModule): void {
    if (event.key === 'Escape' && confirmKey === item.key) {
      event.preventDefault();
      closeConfirm(item.key);
    }
  }

  if (loading && loaded.modules.length === 0) {
    return (
      <p className="muted" role="status">
        Cargando los módulos de {center.name}…
      </p>
    );
  }

  if (loaded.error !== null && loaded.modules.length === 0) {
    return (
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
    );
  }

  const optional = loaded.modules.filter((item) => !item.core);
  const core = loaded.modules.filter((item) => item.core);

  return (
    <div aria-busy={pendingKey !== null || undefined}>
      {/* Región viva: el guardado y su resultado se anuncian sin mover el foco. */}
      <div role="status" aria-live="polite">
        {pendingKey !== null ? (
          <Banner tone="info">
            <p>Guardando el cambio…</p>
          </Banner>
        ) : null}
        {pendingKey === null && outcome?.tone === 'success' ? (
          <Banner tone="success">
            <p>{outcome.text}</p>
          </Banner>
        ) : null}
      </div>
      {outcome?.tone === 'error' ? (
        <Banner tone="error" role="alert">
          <p>{outcome.text}</p>
        </Banner>
      ) : null}

      <h3 className="module-group__title">Módulos opcionales</h3>
      <p className="muted">
        Activa solo lo que este centro usa. Al desactivar un módulo, sus datos se conservan.
      </p>
      <ul className="module-list">
        {optional.map((item) => {
          const reason = blockedReason(item);
          const noteId = `module-note-${item.key}`;
          return (
            <li
              key={item.key}
              className="module-row"
              onKeyDown={(event) => handleRowKeyDown(event, item)}
            >
              <div className="module-row__info">
                <span id={`module-name-${item.key}`} className="module-row__name">
                  {item.name}
                </span>
                {reason ? (
                  <p id={noteId} className="module-row__note">
                    <StatusIcon name="info" size={16} />
                    <span>{reason}</span>
                  </p>
                ) : null}
              </div>
              <div className="module-row__control">
                <ModuleSwitch
                  item={item}
                  disabled={reason !== null}
                  busy={pendingKey === item.key}
                  blocked={pendingKey !== null && pendingKey !== item.key}
                  describedBy={reason ? noteId : undefined}
                  onToggle={() => requestToggle(item)}
                  buttonRef={(element) => {
                    if (element) {
                      switches.current.set(item.key, element);
                    } else {
                      switches.current.delete(item.key);
                    }
                  }}
                />
              </div>
              {confirmKey === item.key ? (
                <div
                  className="confirm"
                  role="group"
                  aria-labelledby={`confirm-title-${item.key}`}
                >
                  <p id={`confirm-title-${item.key}`} className="confirm__title">
                    ¿Desactivar «{item.name}»?
                  </p>
                  <p className="confirm__text">
                    Al desactivar «{item.name}» en {center.name}, los datos se conservan y
                    vuelven al activarlo.
                  </p>
                  <div className="confirm__actions">
                    <button
                      className="btn btn--primary"
                      type="button"
                      autoFocus
                      onClick={() => closeConfirm(item.key)}
                    >
                      Cancelar
                    </button>
                    <button
                      className="btn btn--danger"
                      type="button"
                      onClick={() => void applyChange(item, false)}
                    >
                      Desactivar
                    </button>
                  </div>
                </div>
              ) : null}
            </li>
          );
        })}
      </ul>

      <h3 className="module-group__title">Módulos básicos</h3>
      <p className="muted">Siempre están activos y no se pueden desactivar.</p>
      <ul className="module-list">
        {core.map((item) => (
          <li key={item.key} className="module-row">
            <div className="module-row__info">
              <span className="module-row__name">{item.name}</span>
            </div>
            <div className="module-row__control">
              <span className="chip chip--ok chip--lock">
                <StatusIcon name="lock" size={16} />
                Siempre activo
              </span>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
