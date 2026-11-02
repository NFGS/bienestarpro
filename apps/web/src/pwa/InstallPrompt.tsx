import { useSyncExternalStore } from 'react';
import Banner from '../components/Banner';
import { installController } from './install';
import type { InstallController } from './install';

interface Props {
  /** Controlador de la instalación; se sustituye en las pruebas. */
  controller?: InstallController;
}

/**
 * Oferta de instalar la aplicación (ADR-0008 D5). No ocupa lugar si no hay nada que ofrecer:
 *
 * - Con `beforeinstallprompt` (Chrome, Edge, Android): botón «Instalar BienestarPro».
 * - En iOS, que no tiene ese evento: una instrucción breve que se puede cerrar.
 *
 * Nunca insiste: al instalar o al descartar desaparece y el descarte se recuerda.
 */
export default function InstallPrompt({ controller = installController }: Props) {
  const { mode } = useSyncExternalStore(
    controller.subscribe,
    controller.getSnapshot,
    controller.getSnapshot,
  );

  if (mode === 'none') {
    return null;
  }

  return (
    <div className="pwa-install" role="region" aria-label="Instalar BienestarPro">
      <Banner tone="info">
        {mode === 'prompt' ? (
          <>
            <p>Instala BienestarPro en este dispositivo para abrirla más rápido.</p>
            <div className="banner__actions">
              <button
                className="btn btn--secondary"
                type="button"
                onClick={() => void controller.install()}
              >
                Instalar BienestarPro
              </button>
              <button className="btn btn--tertiary" type="button" onClick={controller.dismiss}>
                Ahora no
              </button>
            </div>
          </>
        ) : (
          <>
            <p>
              <strong>Instala BienestarPro.</strong>
            </p>
            <p>Toca Compartir y luego Añadir a pantalla de inicio.</p>
            <div className="banner__actions">
              <button className="btn btn--secondary" type="button" onClick={controller.dismiss}>
                Entendido
              </button>
            </div>
          </>
        )}
      </Banner>
    </div>
  );
}
