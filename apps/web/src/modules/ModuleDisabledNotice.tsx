import Banner from '../components/Banner';

interface Props {
  /** Nombre del módulo en español; `null` si no se conoce. */
  moduleName: string | null;
  onBack: () => void;
}

/**
 * Aviso amable cuando se intenta usar un módulo que el centro no tiene activo (ADR-0019,
 * regla 3). Una sola acción: volver al inicio. Los datos del módulo no se pierden.
 */
export default function ModuleDisabledNotice({ moduleName, onBack }: Props) {
  return (
    <main className="admin module-notice">
      <h1>Este módulo no está activo</h1>
      <Banner tone="warning" role="alert">
        <p>
          {moduleName
            ? `El módulo «${moduleName}» no está activo para tu centro.`
            : 'Este módulo no está activo para tu centro.'}
        </p>
        <p>Si lo necesitas, pide a tu coordinación que lo active.</p>
      </Banner>
      {/* El foco queda en la única acción: con Enter se vuelve al inicio. */}
      <button className="btn btn--primary" type="button" autoFocus onClick={onBack}>
        Volver al inicio
      </button>
    </main>
  );
}
