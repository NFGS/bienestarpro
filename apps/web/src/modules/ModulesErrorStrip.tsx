import Banner from '../components/Banner';

interface Props {
  message: string;
  /** Hay un reintento en curso. */
  retrying: boolean;
  onRetry: () => void;
}

/**
 * Franja al inicio del contenido cuando no se pudieron cargar los módulos del centro. Persiste
 * hasta que la carga vuelva a funcionar; mientras tanto la aplicación muestra solo el núcleo.
 */
export default function ModulesErrorStrip({ message, retrying, onRetry }: Props) {
  return (
    <div className="modules-strip">
      <Banner tone="error" role="alert">
        <p>{message}</p>
        <div className="banner__actions">
          <button
            className="btn btn--secondary"
            type="button"
            aria-disabled={retrying}
            onClick={() => {
              if (!retrying) {
                onRetry();
              }
            }}
          >
            {retrying ? 'Reintentando…' : 'Reintentar'}
          </button>
        </div>
      </Banner>
    </div>
  );
}
