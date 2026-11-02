import { isCacheToClearOnSignOut } from './sw-policy';

/** Limpieza adicional que se ejecuta junto con el borrado de cachés (ver `registerSignOutCleaner`). */
export type SignOutCleaner = () => void | Promise<void>;

const cleaners = new Set<SignOutCleaner>();

/**
 * Registra una limpieza que debe correr cada vez que termina una sesión (cierre o expiración).
 *
 * Es el punto de enganche para almacenamiento local futuro: la cola de operaciones sin conexión
 * (IndexedDB, ADR-0008 D2), registros de Background Sync, etc. Quien crea ese almacenamiento
 * registra aquí cómo se vacía o se desconecta de la sesión, y `clearAppCaches` lo ejecuta sin
 * tocar la lógica de sesión. Devuelve la función que retira el registro.
 */
export function registerSignOutCleaner(cleaner: SignOutCleaner): () => void {
  cleaners.add(cleaner);
  return () => {
    cleaners.delete(cleaner);
  };
}

async function deleteCaches(): Promise<void> {
  if (typeof caches === 'undefined') {
    // Contexto sin CacheStorage (HTTP sin cifrar fuera de localhost, jsdom): no hay nada que borrar.
    return;
  }
  const names = await caches.keys();
  const results = await Promise.allSettled(
    names.filter(isCacheToClearOnSignOut).map((name) => caches.delete(name)),
  );
  for (const result of results) {
    if (result.status === 'rejected') {
      throw result.reason;
    }
  }
}

/**
 * ÚNICO punto de limpieza de la PWA al terminar una sesión (cierre o expiración): borra todas las
 * cachés de la aplicación y ejecuta las limpiezas registradas (colas locales).
 *
 * Se conserva únicamente la caché del cascarón (`bienestarpro-shell-*`): son los archivos públicos
 * de la compilación, iguales para todas las personas y sin datos, y sin ellos la aplicación no
 * abriría sin conexión (RNF-02). Cualquier otra caché, se llame como se llame, se elimina.
 *
 * Nunca lanza: una limpieza que falla no debe impedir que el cierre de sesión termine ni que las
 * demás limpiezas corran. Los fallos se registran con `console.error`.
 */
export async function clearAppCaches(): Promise<void> {
  const tasks: Array<Promise<void>> = [
    deleteCaches(),
    ...[...cleaners].map(async (cleaner) => {
      await cleaner();
    }),
  ];
  const results = await Promise.allSettled(tasks);
  for (const result of results) {
    if (result.status === 'rejected') {
      console.error('No se pudo limpiar una caché local al cerrar la sesión.', result.reason);
    }
  }
}
