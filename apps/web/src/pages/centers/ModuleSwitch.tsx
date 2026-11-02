import type { CenterModule } from '../../lib/api';

interface Props {
  item: CenterModule;
  /** No se puede cambiar (no disponible, o las reglas de dependencias lo impiden). */
  disabled: boolean;
  /** Este módulo se está guardando. */
  busy: boolean;
  /** Otro módulo se está guardando: se ignoran los clics sin perder el foco. */
  blocked: boolean;
  /** `id` del texto que explica por qué no se puede cambiar. */
  describedBy?: string;
  onToggle: () => void;
  buttonRef: (element: HTMLButtonElement | null) => void;
}

/**
 * Interruptor de texto de un módulo opcional: «Activo» / «Inactivo» (nunca solo color ni solo
 * posición), de 48 px de alto. Es un `button` con `role="switch"`: se opera con Enter y Espacio.
 * Su nombre accesible es «<módulo> <estado>», así la etiqueta visible forma parte del nombre.
 */
export default function ModuleSwitch({
  item,
  disabled,
  busy,
  blocked,
  describedBy,
  onToggle,
  buttonRef,
}: Props) {
  const nameId = `module-name-${item.key}`;
  const stateId = `module-state-${item.key}`;
  return (
    <button
      ref={buttonRef}
      type="button"
      role="switch"
      className="switch"
      aria-checked={item.enabled}
      aria-labelledby={`${nameId} ${stateId}`}
      aria-describedby={describedBy}
      aria-busy={busy || undefined}
      aria-disabled={blocked || undefined}
      disabled={disabled}
      onClick={onToggle}
    >
      <span className="switch__track" aria-hidden="true">
        <span className="switch__thumb" />
      </span>
      <span id={stateId} className="switch__text">
        {busy ? 'Guardando…' : item.enabled ? 'Activo' : 'Inactivo'}
      </span>
    </button>
  );
}
