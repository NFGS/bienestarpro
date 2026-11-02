export type StatusIconName = 'alert' | 'check' | 'info' | 'lock';

interface Props {
  name: StatusIconName;
  /** Lado en píxeles; 24 en banners, 16 dentro de chips (design system). */
  size?: 16 | 24;
}

/**
 * Iconos SVG en línea (trazo de 2 px, sin fuentes de iconos ni peticiones externas).
 * Son decorativos: el significado siempre lo lleva el texto que los acompaña
 * (Regla del Estado con Icono, WCAG 1.4.1).
 */
export default function StatusIcon({ name, size = 24 }: Props) {
  return (
    <svg
      className="status-icon"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      {name === 'alert' ? (
        <>
          <path d="M12 3 2.5 20h19L12 3Z" />
          <path d="M12 10v5" />
          <path d="M12 17.5h.01" />
        </>
      ) : null}
      {name === 'check' ? (
        <>
          <circle cx="12" cy="12" r="9.5" />
          <path d="m8 12.5 2.8 2.8L16 9.5" />
        </>
      ) : null}
      {name === 'info' ? (
        <>
          <circle cx="12" cy="12" r="9.5" />
          <path d="M12 11v5.5" />
          <path d="M12 7.5h.01" />
        </>
      ) : null}
      {name === 'lock' ? (
        <>
          <rect x="4" y="10.5" width="16" height="10" rx="2" />
          <path d="M8 10.5V8a4 4 0 0 1 8 0v2.5" />
        </>
      ) : null}
    </svg>
  );
}
