/**
 * Reglas del build de despliegue del web.
 *
 * `vite build` en modo `production` (el que usan `pnpm -r build` y la CI) sigue
 * funcionando sin variables: la interfaz cae a http://localhost:3001/api, útil en
 * desarrollo. El build que se publica usa `--mode release`
 * (`pnpm --filter @bienestarpro/web build:release`) y exige VITE_API_URL, para
 * que ningún paquete publicado apunte por accidente a localhost.
 */

/** Modo de Vite del build de despliegue. */
export const RELEASE_MODE = 'release';

/**
 * `true` si el valor sirve como URL base de la API: una ruta del mismo origen
 * (`/api`, tras el proxy inverso) o una URL http(s) completa.
 */
export function isValidApiUrl(value: string): boolean {
  if (value.startsWith('/')) {
    // «//host/ruta» es una URL sin esquema, no una ruta del mismo origen.
    return !value.startsWith('//') && !/\s/.test(value);
  }
  try {
    const { protocol } = new URL(value);
    return protocol === 'https:' || protocol === 'http:';
  } catch {
    return false;
  }
}

/**
 * Falla el build si es de despliegue (`--mode release`) y VITE_API_URL falta o
 * no es válida. En cualquier otro modo no hace nada.
 */
export function assertReleaseEnv(
  mode: string,
  env: Readonly<Record<string, string | undefined>>,
): void {
  if (mode !== RELEASE_MODE) {
    return;
  }
  const apiUrl = (env.VITE_API_URL ?? '').trim();
  if (apiUrl === '') {
    throw new Error(
      'Build de despliegue (--mode release): falta VITE_API_URL. ' +
        'Defínela con la URL pública de la API, p. ej. VITE_API_URL=/api (mismo origen) ' +
        'o VITE_API_URL=https://bienestarpro.ejemplo.edu.co/api. ' +
        'Para desarrollo o CI usa `pnpm build`, que no la exige.',
    );
  }
  if (!isValidApiUrl(apiUrl)) {
    throw new Error(
      `Build de despliegue (--mode release): VITE_API_URL «${apiUrl}» no es válida. ` +
        'Usa una ruta que empiece por «/» (p. ej. /api) o una URL http(s) completa.',
    );
  }
}
