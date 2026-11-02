import { useEffect, useRef, useState } from 'react';
import Banner from '../components/Banner';
import { registerServiceWorker } from './register';
import type { ServiceWorkerHandle } from './register';

interface Props {
  /**
   * Registra el service worker. Por omisión solo en la compilación de producción: en desarrollo
   * no hay service worker (devOptions.enabled = false) y no se registra nada.
   */
  enabled?: boolean;
  /** Registro del service worker; se sustituye en las pruebas. */
  register?: typeof registerServiceWorker;
}

/**
 * Registra el service worker y avisa cuando hay una versión nueva (`registerType: 'prompt'`).
 *
 * El aviso es una región `status` (no interrumpe ni roba el foco, no es un diálogo) y nunca
 * recarga sola: la persona decide cuándo, así no se pierde lo que esté escribiendo en un
 * formulario. «Más tarde» lo oculta; vuelve a aparecer si se abre la aplicación de nuevo y la
 * versión nueva sigue en espera.
 */
export default function UpdatePrompt({ enabled = import.meta.env.PROD, register = registerServiceWorker }: Props) {
  const [updateReady, setUpdateReady] = useState(false);
  const [later, setLater] = useState(false);
  const [applying, setApplying] = useState(false);
  const handle = useRef<ServiceWorkerHandle | null>(null);

  useEffect(() => {
    if (!enabled) {
      return undefined;
    }
    const current = register({
      onUpdateReady: () => {
        setUpdateReady(true);
        setLater(false);
      },
    });
    handle.current = current;
    return () => {
      current?.dispose();
      handle.current = null;
    };
  }, [enabled, register]);

  function update(): void {
    setApplying(true);
    handle.current?.applyUpdate();
  }

  const visible = updateReady && !later;

  // La región existe siempre (vacía) para que los lectores de pantalla anuncien el aviso al aparecer.
  return (
    <div className="pwa-notice" role="status">
      {visible ? (
        <Banner tone="info">
          <p>
            <strong>Hay una versión nueva de BienestarPro.</strong>
          </p>
          <p>Termina lo que estás haciendo y toca «Actualizar ahora». La página se recargará.</p>
          <div className="banner__actions">
            <button
              className="btn btn--secondary"
              type="button"
              onClick={update}
              disabled={applying}
              aria-busy={applying}
            >
              {applying ? 'Actualizando…' : 'Actualizar ahora'}
            </button>
            {applying ? null : (
              <button className="btn btn--tertiary" type="button" onClick={() => setLater(true)}>
                Más tarde
              </button>
            )}
          </div>
        </Banner>
      ) : null}
    </div>
  );
}
