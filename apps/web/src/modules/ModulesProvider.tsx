import { useCallback, useEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import { getMyModules, onModuleDisabled } from '../lib/api';
import type { ModuleKey, MyModule } from '../lib/api';
import { describeError } from '../lib/errors';
import { ModulesContext } from './ModulesContext';
import type { ModuleDisabledInfo, ModulesContextValue } from './ModulesContext';
import ModulesErrorStrip from './ModulesErrorStrip';
import ModulesLoading from './ModulesLoading';
import { CORE_MODULE_KEYS } from './module-names';

interface Props {
  /** Token de la sesión; `null` sin sesión (el estado queda vacío). */
  token: string | null;
  children: ReactNode;
}

/** Resultado de la última petición terminada. */
interface Settled {
  /** Identifica la petición (intento + token); `null` mientras no haya terminado ninguna. */
  requestId: string | null;
  centerId: string | null;
  modules: readonly MyModule[];
  error: string | null;
}

const NOTHING: Settled = { requestId: null, centerId: null, modules: [], error: null };

const LOAD_ERROR =
  'No pudimos cargar los módulos de tu centro. Por ahora solo ves las opciones básicas.';

/**
 * Módulos activos del centro de la sesión (ADR-0019, interfaz web).
 *
 * - Carga `GET /me/modules` al iniciar sesión. Esa primera vez muestra una pantalla de carga;
 *   los reintentos y las recargas posteriores no vacían la pantalla (se perdería el estado de
 *   la página abierta).
 * - Si la carga falla: franja de error con «Reintentar» y solo el núcleo disponible
 *   (`isEnabled` falso para los opcionales). El servidor sigue siendo la barrera real.
 * - Ante un `403 MODULE_DISABLED` de cualquier llamada (ver `onModuleDisabled`), recarga la
 *   lista y deja constancia en `disabledModule` hasta que la lista nueva la reemplace.
 * - Al cerrar sesión se descarta todo, también lo que estuviera en camino.
 */
export default function ModulesProvider({ token, children }: Props) {
  const [settled, setSettled] = useState<Settled>(NOTHING);
  const [attempt, setAttempt] = useState(0);
  const [disabled, setDisabled] = useState<ModuleDisabledInfo | null>(null);

  // Sin sesión no se conserva nada del usuario anterior (se corrige en el propio render).
  if (token === null && (settled !== NOTHING || attempt !== 0 || disabled !== null)) {
    setSettled(NOTHING);
    setAttempt(0);
    setDisabled(null);
  }

  useEffect(() => {
    if (token === null) {
      return undefined;
    }
    const requestId = `${attempt}:${token}`;
    let active = true;
    getMyModules(token).then(
      (response) => {
        if (active) {
          setSettled({
            requestId,
            centerId: response.centerId,
            modules: response.modules,
            error: null,
          });
          // La lista nueva es ahora la fuente de verdad sobre qué módulos están activos.
          setDisabled(null);
        }
      },
      (err: unknown) => {
        if (active) {
          setSettled({
            requestId,
            centerId: null,
            modules: [],
            error: describeError(err, LOAD_ERROR),
          });
        }
      },
    );
    return () => {
      active = false;
    };
  }, [token, attempt]);

  useEffect(() => {
    if (token === null) {
      return undefined;
    }
    return onModuleDisabled((event) => {
      setDisabled({ key: event.module, message: event.message });
      setAttempt((current) => current + 1);
    });
  }, [token]);

  const reload = useCallback(() => {
    setAttempt((current) => current + 1);
  }, []);
  const dismissDisabledModule = useCallback(() => {
    setDisabled(null);
  }, []);

  const currentRequestId = token === null ? null : `${attempt}:${token}`;
  const loading = currentRequestId !== null && settled.requestId !== currentRequestId;
  const bootstrapping = token !== null && settled.requestId === null;

  const value = useMemo<ModulesContextValue>(() => {
    const enabledKeys = new Set<string>(
      settled.modules.filter((item) => item.enabled).map((item) => item.key),
    );
    return {
      centerId: settled.centerId,
      modules: settled.modules,
      ready: settled.requestId !== null && settled.error === null,
      loading,
      error: settled.error,
      isEnabled: (moduleKey: ModuleKey) =>
        CORE_MODULE_KEYS.has(moduleKey) || enabledKeys.has(moduleKey),
      nameOf: (moduleKey: string) =>
        settled.modules.find((item) => item.key === moduleKey)?.name ?? null,
      reload,
      disabledModule: disabled,
      dismissDisabledModule,
    };
  }, [settled, loading, disabled, reload, dismissDisabledModule]);

  return (
    <ModulesContext.Provider value={value}>
      {bootstrapping ? (
        <ModulesLoading />
      ) : (
        <>
          {token !== null && settled.error !== null ? (
            <ModulesErrorStrip
              message={settled.error}
              retrying={loading}
              onRetry={reload}
            />
          ) : null}
          {children}
        </>
      )}
    </ModulesContext.Provider>
  );
}
