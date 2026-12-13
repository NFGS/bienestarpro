import { isCacheToClearOnSignOut } from './sw-policy';

/**
 * Borra las cachés que pueden contener datos de una persona al cerrar sesión o al expirar. Conserva
 * solo el cascarón público (sin datos) para que la aplicación siga abriendo sin conexión.
 */
export async function clearPersonalCaches(): Promise<void> {
  if (typeof caches === 'undefined') {
    return;
  }
  const names = await caches.keys();
  await Promise.all(names.filter(isCacheToClearOnSignOut).map((name) => caches.delete(name)));
}
