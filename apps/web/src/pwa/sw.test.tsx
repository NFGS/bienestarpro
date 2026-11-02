/**
 * Prueba de la configuración REAL del service worker (`sw.ts`), cargada con Workbox de verdad en
 * un entorno de service worker simulado: las peticiones pasan por el enrutador de Workbox igual
 * que en el navegador, y la prueba observa qué se pidió a la red y qué se guardó en cachés.
 *
 * Es la red de seguridad de ADR-0008 / RNF-12: falla si alguna regla de caché admite `/api`, si
 * se pierde la regla de «solo red» para la API y lo autenticado, o si se agrega una estrategia
 * que guarde respuestas.
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { CacheFirst, CacheOnly, NetworkFirst, NetworkOnly, StaleWhileRevalidate } from 'workbox-strategies';
import { registerRoute, setCatchHandler, setDefaultHandler } from 'workbox-routing';
import { FakeCacheStorage } from '../test/cache-storage';
import { RUNTIME_CACHE_NAME, SHELL_CACHE_NAME } from './sw-policy';

// Se envuelven (sin cambiar su comportamiento) para poder revisar qué reglas registra `sw.ts`.
vi.mock('workbox-routing', async (importOriginal) => {
  const actual = await importOriginal<typeof import('workbox-routing')>();
  return {
    ...actual,
    registerRoute: vi.fn(actual.registerRoute),
    setDefaultHandler: vi.fn(actual.setDefaultHandler),
    setCatchHandler: vi.fn(actual.setCatchHandler),
  };
});

const ORIGIN = 'http://localhost:3000';
const NETWORK_BODY = 'respuesta de la red con datos personales';

class FakeExtendableEvent extends Event {
  readonly promises: Array<Promise<unknown>> = [];
  waitUntil(promise: Promise<unknown>): void {
    this.promises.push(promise);
  }
}

class FakeFetchEvent extends FakeExtendableEvent {
  readonly request: Request;
  readonly preloadResponse = Promise.resolve(undefined);
  response: Promise<Response> | undefined;

  constructor(request: Request) {
    super('fetch');
    this.request = request;
  }

  respondWith(response: Promise<Response> | Response): void {
    this.response = Promise.resolve(response);
  }
}

const cacheStorage = new FakeCacheStorage();
const fetchMock = vi.fn<(request: Request) => Promise<Response>>();
const claim = vi.fn<() => Promise<void>>();
const skipWaiting = vi.fn<() => Promise<void>>();

const MANIFEST = [
  { url: 'index.html', revision: 'r1' },
  { url: 'offline.html', revision: 'r2' },
  { url: 'assets/index-abc.js', revision: null },
];

interface RegisteredRoute {
  capture: (options: { url: URL; request: Request; sameOrigin: boolean }) => unknown;
  handler: unknown;
}
// Los espías se vacían antes de cada prueba: lo que registró `sw.ts` al cargarse se copia aquí.
let registered: RegisteredRoute[] = [];
let defaultHandler: unknown;
let catchHandlerCount = 0;

/**
 * Un Request que resuelve rutas relativas contra el origen de la página, como hace el navegador
 * (`new Request('/index.html')` dentro de un service worker). El de Node exige una URL absoluta y
 * Workbox crea así la petición del cascarón en `createHandlerBoundToURL`.
 */
const NativeRequest = Request;
class BasedRequest extends NativeRequest {
  constructor(input: RequestInfo | URL, init?: RequestInit) {
    super(typeof input === 'string' ? new URL(input, ORIGIN).href : input, init);
  }
}

beforeAll(async () => {
  vi.stubGlobal('__WB_DISABLE_DEV_LOGS', true);
  vi.stubGlobal('Request', BasedRequest);
  vi.stubGlobal('ExtendableEvent', FakeExtendableEvent);
  vi.stubGlobal('FetchEvent', FakeFetchEvent);
  vi.stubGlobal('caches', cacheStorage);
  vi.stubGlobal('fetch', fetchMock);
  vi.stubGlobal('clients', { claim });
  vi.stubGlobal('skipWaiting', skipWaiting);
  vi.stubGlobal('__WB_MANIFEST', MANIFEST);

  await import('./sw');

  registered = vi
    .mocked(registerRoute)
    .mock.calls.map(([capture, handler]) => ({ capture, handler })) as unknown as RegisteredRoute[];
  defaultHandler = vi.mocked(setDefaultHandler).mock.calls[0]?.[0];
  catchHandlerCount = vi.mocked(setCatchHandler).mock.calls.length;
});

afterAll(() => {
  vi.unstubAllGlobals();
});

beforeEach(() => {
  cacheStorage.reset();
  const shell = cacheStorage.seed(SHELL_CACHE_NAME);
  shell.entries.set(`${ORIGIN}/index.html?__WB_REVISION__=r1`, new Response('PÁGINA PRINCIPAL'));
  shell.entries.set(`${ORIGIN}/offline.html?__WB_REVISION__=r2`, new Response('PÁGINA SIN CONEXIÓN'));
  shell.entries.set(`${ORIGIN}/assets/index-abc.js`, new Response('SCRIPT DEL CASCARÓN'));
  fetchMock.mockReset();
  fetchMock.mockImplementation(() =>
    Promise.resolve(
      new Response(NETWORK_BODY, { headers: { 'Cache-Control': 'public, max-age=31536000' } }),
    ),
  );
  claim.mockReset();
  skipWaiting.mockReset();
});

/** Petición GET como la vería el service worker. `navigate` marca una navegación de página. */
function makeRequest(
  address: string,
  init: { headers?: Record<string, string>; navigate?: boolean; method?: string } = {},
): Request {
  const request = new Request(new URL(address, ORIGIN), {
    method: init.method ?? 'GET',
    headers: init.headers,
  });
  if (init.navigate) {
    // El constructor de Request no admite `navigate`; solo el navegador lo asigna.
    Object.defineProperty(request, 'mode', { value: 'navigate' });
  }
  return request;
}

/** Entrega la petición al enrutador de Workbox y devuelve lo que el service worker respondió. */
async function send(request: Request): Promise<{ handled: boolean; response?: Response }> {
  const event = new FakeFetchEvent(request);
  self.dispatchEvent(event);
  if (event.response === undefined) {
    return { handled: false };
  }
  const response = await event.response;
  await Promise.all(event.promises);
  return { handled: true, response };
}

describe('service worker: reglas registradas', () => {
  it('la primera regla es «solo red» para la API y todo lo que lleve Authorization', () => {
    const [first] = registered;

    expect(first).toBeDefined();
    expect(first!.handler).toBeInstanceOf(NetworkOnly);
    const match = (address: string, headers?: Record<string, string>) =>
      first!.capture({
        url: new URL(address, ORIGIN),
        request: makeRequest(address, { headers }),
        sameOrigin: true,
      });
    expect(match('/api/auth/me')).toBeTruthy();
    expect(match('/api')).toBeTruthy();
    expect(match('/assets/index-abc.js', { Authorization: 'Bearer t' })).toBeTruthy();
    expect(match('/assets/index-abc.js')).toBeFalsy();
  });

  it('ninguna regla de ejecución usa una estrategia que guarde respuestas', () => {
    const caching = [CacheFirst, CacheOnly, NetworkFirst, StaleWhileRevalidate];
    for (const { handler } of registered) {
      for (const strategy of caching) {
        expect(handler, strategy.name).not.toBeInstanceOf(strategy);
      }
    }
    for (const strategy of caching) {
      expect(defaultHandler, strategy.name).not.toBeInstanceOf(strategy);
    }
    // El resto de peticiones va a la red, sin caché.
    expect(defaultHandler).toBeInstanceOf(NetworkOnly);
    expect(catchHandlerCount).toBe(1);
  });

  it('solo hay dos reglas propias (la de la API y la de la navegación): una regla nueva se revisa aquí', () => {
    expect(registered).toHaveLength(2);
    // La regla de la navegación nunca puede quedar por delante de la de la API.
    const [, spa] = registered;
    expect(
      spa!.capture({
        url: new URL('/api/auth/me', ORIGIN),
        request: makeRequest('/api/auth/me', { navigate: true }),
        sameOrigin: true,
      }),
    ).toBeFalsy();
  });

  it('la precaché lee de la caché del cascarón con nombre versionado', async () => {
    const { response } = await send(makeRequest('/assets/index-abc.js'));

    expect(await response!.text()).toBe('SCRIPT DEL CASCARÓN');
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe('service worker: la API y lo autenticado nunca se guardan', () => {
  const CASES: Array<[string, string, Record<string, string> | undefined]> = [
    ['la API sin credenciales', '/api/auth/login', undefined],
    ['la API con token', '/api/me/modules', { Authorization: 'Bearer token-de-prueba' }],
    ['la raíz de la API', '/api', undefined],
    ['la API en mayúsculas', '/API/me/modules', undefined],
    ['la API con letras codificadas', '/%61pi/centers', undefined],
    ['la API con barra doble', '//api/centers', undefined],
    ['un recurso del cascarón pedido con token', '/assets/index-abc.js', { Authorization: 'Bearer t' }],
    ['una imagen cualquiera pedida con token', '/fotos/aprendiz.png', { Authorization: 'Bearer t' }],
    ['la API en otro origen (desarrollo)', 'http://localhost:3001/api/users', undefined],
    ['un tercero con token', 'https://otro.example/datos', { Authorization: 'Bearer t' }],
  ];

  it.each(CASES)('%s va solo a la red y no deja nada en ninguna caché', async (_name, address, headers) => {
    const request = makeRequest(address.startsWith('//') ? `${ORIGIN}${address}` : address, { headers });
    const opened = cacheStorage.opened.length;

    const { handled, response } = await send(request);

    expect(handled).toBe(true);
    expect(await response!.text()).toBe(NETWORK_BODY);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(cacheStorage.writes).toEqual([]);
    expect(cacheStorage.opened.length).toBe(opened);
    expect(cacheStorage.allUrls().filter((cached) => /\/api\b/i.test(cached))).toEqual([]);
  });

  it('sin conexión la API falla como fallaría sin service worker: nunca se sirve una copia', async () => {
    // Una caché ajena con una copia de la API no debe servirse jamás.
    cacheStorage.seed('copia-vieja', ['/api/me/modules']);
    fetchMock.mockRejectedValue(new TypeError('Failed to fetch'));

    const { response } = await send(makeRequest('/api/me/modules', { headers: { Authorization: 'Bearer t' } }));

    expect(response!.type).toBe('error');
    expect(cacheStorage.writes).toEqual([]);
  });

  it('las peticiones que no son GET no pasan por ninguna regla ni caché', async () => {
    const result = await send(makeRequest('/api/auth/login', { method: 'POST' }));

    expect(result.handled).toBe(false);
    expect(fetchMock).not.toHaveBeenCalled();
    expect(cacheStorage.writes).toEqual([]);
  });

  it('una petición sin regla (p. ej. una imagen externa) va a la red y no se guarda', async () => {
    const { response } = await send(makeRequest('https://cdn.example/logo.png'));

    expect(await response!.text()).toBe(NETWORK_BODY);
    expect(cacheStorage.writes).toEqual([]);
  });
});

describe('service worker: navegación', () => {
  it.each(['/', '/groups', '/groups/12/learners'])(
    'una navegación a %s se responde con index.html de la precaché, sin pedir nada a la red',
    async (path) => {
      const { response } = await send(makeRequest(path, { navigate: true }));

      expect(await response!.text()).toBe('PÁGINA PRINCIPAL');
      expect(fetchMock).not.toHaveBeenCalled();
    },
  );

  it.each(['/api', '/api/auth/me', '/API/me/modules', '/%61pi/centers'])(
    'una navegación a %s NO recibe index.html: va a la red',
    async (path) => {
      const { response } = await send(makeRequest(path, { navigate: true }));

      expect(await response!.text()).toBe(NETWORK_BODY);
      expect(fetchMock).toHaveBeenCalledTimes(1);
      expect(cacheStorage.writes).toEqual([]);
    },
  );

  it('una navegación a un archivo (p. ej. /informe.pdf) no recibe index.html', async () => {
    const { response } = await send(makeRequest('/informe.pdf', { navigate: true }));

    expect(await response!.text()).toBe(NETWORK_BODY);
  });

  it('sin conexión, una navegación que no es de la SPA muestra la página sin conexión en español', async () => {
    fetchMock.mockRejectedValue(new TypeError('Failed to fetch'));

    const api = await send(makeRequest('/api/auth/me', { navigate: true }));
    const file = await send(makeRequest('/informe.pdf', { navigate: true }));

    expect(await api.response!.text()).toBe('PÁGINA SIN CONEXIÓN');
    expect(await file.response!.text()).toBe('PÁGINA SIN CONEXIÓN');
  });

  it('sin conexión, lo que no es una navegación falla sin página de respaldo', async () => {
    fetchMock.mockRejectedValue(new TypeError('Failed to fetch'));

    const { response } = await send(makeRequest('/foto.png'));

    expect(response!.type).toBe('error');
  });

  it('si la precaché se perdió y no hay red, la navegación falla limpio (sin excepción)', async () => {
    cacheStorage.reset();
    fetchMock.mockRejectedValue(new TypeError('Failed to fetch'));

    const { response } = await send(makeRequest('/groups', { navigate: true }));

    expect(response!.type).toBe('error');
  });
});

describe('service worker: actualización con aviso', () => {
  function postMessage(data: unknown): void {
    self.dispatchEvent(new MessageEvent('message', { data }));
  }

  it('la versión nueva espera: solo el mensaje SKIP_WAITING la activa', () => {
    expect(skipWaiting).not.toHaveBeenCalled();

    postMessage({ type: 'OTRO_MENSAJE' });
    postMessage('SKIP_WAITING');
    postMessage(null);
    postMessage(undefined);
    expect(skipWaiting).not.toHaveBeenCalled();

    postMessage({ type: 'SKIP_WAITING' });
    expect(skipWaiting).toHaveBeenCalledTimes(1);
  });
});

describe('service worker: activación y limpieza', () => {
  async function activate(): Promise<void> {
    const event = new FakeExtendableEvent('activate');
    self.dispatchEvent(event);
    await Promise.all(event.promises);
  }

  it('borra las cachés viejas de la aplicación y conserva las vigentes y las ajenas', async () => {
    cacheStorage.seed('bienestarpro-shell-v0', ['/index.html']);
    cacheStorage.seed('bienestarpro-datos-v1', ['/api/me/modules']);
    cacheStorage.seed(RUNTIME_CACHE_NAME);
    cacheStorage.seed('otra-aplicacion-v3', ['/algo']);

    await activate();

    expect(await cacheStorage.keys()).toEqual(
      expect.arrayContaining([SHELL_CACHE_NAME, RUNTIME_CACHE_NAME, 'otra-aplicacion-v3']),
    );
    expect(await cacheStorage.keys()).not.toContain('bienestarpro-shell-v0');
    expect(await cacheStorage.keys()).not.toContain('bienestarpro-datos-v1');
  });

  it('la precaché conserva solo lo que figura en la lista del cascarón', async () => {
    cacheStorage.caches
      .get(SHELL_CACHE_NAME)!
      .entries.set(`${ORIGIN}/assets/viejo-123.js`, new Response('de una versión anterior'));

    await activate();

    const kept = [...cacheStorage.caches.get(SHELL_CACHE_NAME)!.entries.keys()];
    expect(kept).not.toContain(`${ORIGIN}/assets/viejo-123.js`);
    expect(kept).toContain(`${ORIGIN}/assets/index-abc.js`);
  });

  it('la primera instalación toma el control de la página abierta', async () => {
    await activate();

    expect(claim).toHaveBeenCalledTimes(1);
  });
});
