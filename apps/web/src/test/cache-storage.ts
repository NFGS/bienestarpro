/**
 * CacheStorage simulado para las pruebas de la PWA (jsdom no trae `caches`).
 *
 * Guarda respuestas en memoria por nombre de caché y registra cada escritura para que una prueba
 * pueda afirmar que algo NO se guardó. Implementa solo lo que usan el código de la aplicación y
 * Workbox: `open`, `keys`, `has`, `delete` y, por caché, `put`, `match`, `keys`, `delete`.
 */
export class FakeCache {
  readonly entries = new Map<string, Response>();
  private readonly onWrite: (url: string) => void;

  constructor(onWrite: (url: string) => void) {
    this.onWrite = onWrite;
  }

  put(request: RequestInfo | URL, response: Response): Promise<void> {
    const url = FakeCache.urlOf(request);
    this.onWrite(url);
    this.entries.set(url, response);
    return Promise.resolve();
  }

  match(request: RequestInfo | URL): Promise<Response | undefined> {
    const found = this.entries.get(FakeCache.urlOf(request));
    return Promise.resolve(found ? found.clone() : undefined);
  }

  keys(): Promise<Request[]> {
    return Promise.resolve([...this.entries.keys()].map((url) => new Request(url)));
  }

  delete(request: RequestInfo | URL): Promise<boolean> {
    return Promise.resolve(this.entries.delete(FakeCache.urlOf(request)));
  }

  static urlOf(request: RequestInfo | URL): string {
    if (typeof request === 'string') {
      return new URL(request, 'http://localhost:3000').href;
    }
    return request instanceof URL ? request.href : request.url;
  }
}

export class FakeCacheStorage {
  readonly caches = new Map<string, FakeCache>();
  /** Direcciones escritas en cualquier caché, en orden (aunque después se borren). */
  readonly writes: string[] = [];
  /** Nombres de caché que se abrieron, en orden. */
  readonly opened: string[] = [];
  /** Nombres de caché cuyo borrado debe fallar (para probar la tolerancia a errores). */
  readonly failDelete = new Set<string>();

  /** Crea una caché ya poblada, como la dejaría una sesión anterior. */
  seed(name: string, urls: readonly string[] = []): FakeCache {
    const cache = new FakeCache((url) => this.writes.push(url));
    for (const url of urls) {
      cache.entries.set(new URL(url, 'http://localhost:3000').href, new Response('contenido'));
    }
    this.caches.set(name, cache);
    return cache;
  }

  open(name: string): Promise<FakeCache> {
    this.opened.push(name);
    return Promise.resolve(this.caches.get(name) ?? this.seed(name));
  }

  has(name: string): Promise<boolean> {
    return Promise.resolve(this.caches.has(name));
  }

  /** `caches.match`: busca en la caché indicada por `cacheName` o, si no hay, en todas. */
  match(
    request: RequestInfo | URL,
    options?: { cacheName?: string },
  ): Promise<Response | undefined> {
    const names = options?.cacheName === undefined ? [...this.caches.keys()] : [options.cacheName];
    for (const name of names) {
      const found = this.caches.get(name)?.entries.get(FakeCache.urlOf(request));
      if (found) {
        return Promise.resolve(found.clone());
      }
    }
    return Promise.resolve(undefined);
  }

  keys(): Promise<string[]> {
    return Promise.resolve([...this.caches.keys()]);
  }

  delete(name: string): Promise<boolean> {
    if (this.failDelete.has(name)) {
      return Promise.reject(new Error(`no se pudo borrar ${name}`));
    }
    return Promise.resolve(this.caches.delete(name));
  }

  /** Todas las direcciones que hay hoy guardadas, en todas las cachés. */
  allUrls(): string[] {
    return [...this.caches.values()].flatMap((cache) => [...cache.entries.keys()]);
  }

  /** Vuelve al estado inicial (sin cachés ni registros), conservando la misma instancia. */
  reset(): void {
    this.caches.clear();
    this.writes.length = 0;
    this.opened.length = 0;
    this.failDelete.clear();
  }
}
