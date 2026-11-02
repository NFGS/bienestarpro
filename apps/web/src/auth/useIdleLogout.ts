import { useCallback, useEffect, useRef, useState } from 'react';

interface Options {
  /** Segundos de inactividad; `null` desactiva el cierre automático. */
  timeoutSeconds: number | null;
  /** Se llama al cumplirse la inactividad. */
  onExpire: () => void;
  /** Antelación del aviso, en segundos. */
  warningSeconds?: number;
}

interface IdleState {
  /** Hay que mostrar el aviso «¿Sigues ahí?». */
  warning: boolean;
  /** Reinicia el temporizador (botón «Seguir aquí»). */
  stay: () => void;
}

/**
 * Cierre por inactividad de la sesión en computador compartido (ADR-0021 §Web.6).
 *
 * Cualquier interacción (puntero, teclado, toque o desplazamiento) reinicia la cuenta. El aviso
 * aparece `warningSeconds` antes del cierre para que la persona pueda evitarlo. En sesiones que
 * no son de computador compartido se pasa `null` y no se programa nada.
 */
export function useIdleLogout({
  timeoutSeconds,
  onExpire,
  warningSeconds = 60,
}: Options): IdleState {
  const [warned, setWarned] = useState(false);
  const expireRef = useRef(onExpire);
  const resetRef = useRef<() => void>(() => setWarned(false));

  useEffect(() => {
    expireRef.current = onExpire;
  }, [onExpire]);

  const active = timeoutSeconds !== null && timeoutSeconds > 0;

  useEffect(() => {
    if (!active || timeoutSeconds === null) {
      resetRef.current = () => setWarned(false);
      return undefined;
    }

    const totalMs = timeoutSeconds * 1000;
    const warnMs = Math.max(0, totalMs - warningSeconds * 1000);
    let warnTimer: ReturnType<typeof setTimeout> | undefined;
    let expireTimer: ReturnType<typeof setTimeout> | undefined;

    const schedule = (resetWarning: boolean): void => {
      if (warnTimer !== undefined) {
        clearTimeout(warnTimer);
      }
      if (expireTimer !== undefined) {
        clearTimeout(expireTimer);
      }
      if (resetWarning) {
        setWarned(false);
      }
      warnTimer = setTimeout(() => setWarned(true), warnMs);
      expireTimer = setTimeout(() => expireRef.current(), totalMs);
    };

    resetRef.current = () => schedule(true);

    const activity = (): void => schedule(true);
    const events: readonly (keyof DocumentEventMap)[] = [
      'pointerdown',
      'keydown',
      'touchstart',
      'scroll',
    ];
    for (const eventName of events) {
      document.addEventListener(eventName, activity as EventListener, {
        passive: true,
      });
    }
    // En el montaje no hace falta limpiar el aviso: el estado inicial es `false`.
    schedule(false);

    return () => {
      if (warnTimer !== undefined) {
        clearTimeout(warnTimer);
      }
      if (expireTimer !== undefined) {
        clearTimeout(expireTimer);
      }
      for (const eventName of events) {
        document.removeEventListener(eventName, activity as EventListener);
      }
      resetRef.current = () => setWarned(false);
    };
  }, [active, timeoutSeconds, warningSeconds]);

  const stay = useCallback(() => {
    setWarned(false);
    resetRef.current();
  }, []);

  return { warning: active && warned, stay };
}
