import { afterEach } from 'vitest';

// El router por hash conserva la URL entre montajes de jsdom; cada prueba parte de la raíz.
afterEach(() => {
  if (typeof window !== 'undefined') {
    window.history.replaceState({}, '', '/');
  }
});
