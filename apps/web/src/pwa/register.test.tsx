import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SERVICE_WORKER_URL, registerServiceWorker } from './register';

// Workbox de verdad necesita un service worker; aquí se simula el registro (como pide el paquete).
const fake = vi.hoisted(() => {
  type Listener = (event?: unknown) => void;
  class FakeWorkbox {
    readonly url: string;
    readonly listeners = new Map<string, Set<Listener>>();
    register = vi.fn<() => Promise<undefined>>(() =>
      fake.failRegister ? Promise.reject(new Error('SecurityError')) : Promise.resolve(undefined),
    );
    messageSkipWaiting = vi.fn<() => void>();

    constructor(url: string) {
      this.url = url;
      fake.instances.push(this);
    }

    addEventListener(type: string, listener: Listener): void {
      const set = this.listeners.get(type) ?? new Set<Listener>();
      set.add(listener);
      this.listeners.set(type, set);
    }

    removeEventListener(type: string, listener: Listener): void {
      this.listeners.get(type)?.delete(listener);
    }

    /** Lo que haría el navegador: avisa a quienes escuchan este evento. */
    emit(type: string): void {
      for (const listener of [...(this.listeners.get(type) ?? [])]) {
        listener();
      }
    }

    listenerCount(type: string): number {
      return this.listeners.get(type)?.size ?? 0;
    }
  }
  const state = { instances: [] as FakeWorkbox[], failRegister: false, FakeWorkbox };
  return state;
});

// vi.mock se eleva por encima de los imports: `register.ts` recibe el Workbox simulado.
vi.mock('workbox-window', () => ({ Workbox: fake.FakeWorkbox }));

function supportServiceWorkers(supported: boolean): void {
  if (supported) {
    Object.defineProperty(navigator, 'serviceWorker', { value: {}, configurable: true });
  } else {
    // jsdom no trae service workers: basta con dejar que no exista.
    Reflect.deleteProperty(navigator, 'serviceWorker');
  }
}

beforeEach(() => {
  fake.instances.length = 0;
  fake.failRegister = false;
  supportServiceWorkers(true);
});

afterEach(() => {
  supportServiceWorkers(false);
  vi.restoreAllMocks();
});

function current(): InstanceType<typeof fake.FakeWorkbox> {
  const instance = fake.instances[0];
  if (!instance) {
    throw new Error('No se creó ningún Workbox');
  }
  return instance;
}

describe('registerServiceWorker', () => {
  it('registra el service worker que emite la compilación (/sw.js)', () => {
    const handle = registerServiceWorker({ onUpdateReady: vi.fn() });

    expect(handle).not.toBeNull();
    expect(fake.instances).toHaveLength(1);
    expect(current().url).toBe(SERVICE_WORKER_URL);
    expect(SERVICE_WORKER_URL).toBe('/sw.js');
    expect(current().register).toHaveBeenCalledTimes(1);
  });

  it('si el navegador no admite service workers no registra nada y lo indica', () => {
    supportServiceWorkers(false);

    expect(registerServiceWorker({ onUpdateReady: vi.fn() })).toBeNull();
    expect(fake.instances).toHaveLength(0);
  });

  it('avisa cuando una versión nueva queda en espera, sin activarla ni recargar por su cuenta', () => {
    const onUpdateReady = vi.fn();
    const reload = vi.fn();
    registerServiceWorker({ onUpdateReady, reload });

    current().emit('waiting');

    expect(onUpdateReady).toHaveBeenCalledTimes(1);
    expect(current().messageSkipWaiting).not.toHaveBeenCalled();
    expect(reload).not.toHaveBeenCalled();
  });

  it('applyUpdate pide a la versión nueva que tome el control y, cuando lo hace, recarga una vez', () => {
    const reload = vi.fn();
    const handle = registerServiceWorker({ onUpdateReady: vi.fn(), reload })!;

    handle.applyUpdate();
    expect(current().messageSkipWaiting).toHaveBeenCalledTimes(1);
    expect(reload).not.toHaveBeenCalled();

    current().emit('controlling');
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it('si el cambio de control lo provocó otra pestaña, esta no se recarga (no interrumpe formularios)', () => {
    const reload = vi.fn();
    registerServiceWorker({ onUpdateReady: vi.fn(), reload });

    current().emit('controlling');

    expect(reload).not.toHaveBeenCalled();
  });

  it('si el registro falla, la aplicación sigue funcionando sin excepción', async () => {
    fake.failRegister = true;

    const handle = registerServiceWorker({ onUpdateReady: vi.fn() });
    // Deja correr la promesa rechazada: si no se atendiera, Vitest fallaría por rechazo sin manejar.
    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(handle).not.toBeNull();
    expect(current().register).toHaveBeenCalledTimes(1);
  });

  it('dispose deja de escuchar los avisos', () => {
    const onUpdateReady = vi.fn();
    const reload = vi.fn();
    const handle = registerServiceWorker({ onUpdateReady, reload })!;
    expect(current().listenerCount('waiting')).toBe(1);
    expect(current().listenerCount('controlling')).toBe(1);

    handle.dispose();
    current().emit('waiting');
    current().emit('controlling');

    expect(current().listenerCount('waiting')).toBe(0);
    expect(current().listenerCount('controlling')).toBe(0);
    expect(onUpdateReady).not.toHaveBeenCalled();
    expect(reload).not.toHaveBeenCalled();
  });
});
