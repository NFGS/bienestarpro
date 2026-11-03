import { useCallback, useEffect, useState } from 'react';

/**
 * Router mínimo por hash para una vista de tipo string. Mantiene el estado de React, permite
 * enlaces profundos (#/usuarios), atrás/adelante del navegador y no necesita dependencias.
 */
export function useHashView<T extends string>(
  initial: T,
  parse: (hash: string) => T | null,
  format: (view: T) => string,
): [T, (view: T) => void] {
  const read = (): T => parse(window.location.hash) ?? initial;
  const [view, setViewState] = useState<T>(read);

  useEffect(() => {
    const onHashChange = (): void => setViewState(read());
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
    // `read` depende de parse/initial, que son estables en el uso normal.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initial, parse]);

  const setView = useCallback(
    (next: T): void => {
      setViewState(next);
      const hash = format(next);
      if (window.location.hash !== hash) {
        window.location.hash = hash;
      }
    },
    [format],
  );

  return [view, setView];
}
