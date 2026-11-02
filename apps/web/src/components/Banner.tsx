import type { ReactNode } from 'react';
import StatusIcon from './StatusIcon';

type Tone = 'error' | 'success' | 'info' | 'warning';

interface Props {
  tone: Tone;
  /** `alert` para errores y avisos que interrumpen; `status` para confirmaciones. */
  role?: 'alert' | 'status';
  children: ReactNode;
}

const ICON_OF_TONE = {
  error: 'alert',
  warning: 'alert',
  success: 'check',
  info: 'info',
} as const;

/**
 * Banner de estado del design system: franja con icono y texto (nunca solo color).
 * Los colores salen de las clases `banner--<tono>` de index.css.
 */
export default function Banner({ tone, role, children }: Props) {
  return (
    <div className={`banner banner--${tone} banner--icon`} role={role}>
      <StatusIcon name={ICON_OF_TONE[tone]} />
      <div className="banner__body">{children}</div>
    </div>
  );
}
