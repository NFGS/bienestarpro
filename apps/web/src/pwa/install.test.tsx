import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Mock } from 'vitest';
import InstallPrompt from './InstallPrompt';
import {
  INSTALL_DISMISSED_KEY,
  INSTALL_DISMISS_MEMORY_MS,
  createInstallController,
  isIosDevice,
} from './install';
import type { BeforeInstallPromptEvent, InstallController, InstallEnvironment } from './install';

const NOW = Date.UTC(2026, 9, 31, 12, 0, 0);
const DAY = 24 * 60 * 60 * 1000;

const ANDROID_UA = 'Mozilla/5.0 (Linux; Android 14; SM-A145M) AppleWebKit/537.36 Chrome/130.0 Mobile Safari/537.36';
const IPHONE_UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 Version/17.5 Mobile/15E148 Safari/604.1';
const MAC_UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Version/17.5 Safari/605.1.15';

interface TestEnv {
  env: InstallEnvironment;
  target: EventTarget;
  store: Map<string, string>;
  clock: { now: number };
}

/** Entorno simulado del navegador. Se puede reutilizar el `store` para simular otra visita. */
function makeEnv(
  overrides: Partial<InstallEnvironment> = {},
  store: Map<string, string> = new Map(),
): TestEnv {
  const target = new EventTarget();
  const clock = { now: NOW };
  const env: InstallEnvironment = {
    target,
    storage: {
      getItem: (key) => store.get(key) ?? null,
      setItem: (key, value) => {
        store.set(key, value);
      },
    },
    userAgent: ANDROID_UA,
    platform: 'Linux armv8l',
    maxTouchPoints: 5,
    isStandalone: () => false,
    now: () => clock.now,
    ...overrides,
  };
  return { env, target, store, clock };
}

interface FakeInstallEvent extends BeforeInstallPromptEvent {
  prompt: Mock<() => Promise<void>>;
}

/** `beforeinstallprompt` como lo dispara Chromium; `outcome` es lo que elige la persona. */
function installEvent(outcome: 'accepted' | 'dismissed' = 'accepted'): FakeInstallEvent {
  const event = new Event('beforeinstallprompt', { cancelable: true });
  return Object.assign(event, {
    prompt: vi.fn<() => Promise<void>>(() => Promise.resolve()),
    userChoice: Promise.resolve({ outcome, platform: 'web' }),
  }) as FakeInstallEvent;
}

const controllers: InstallController[] = [];
function makeController(env: InstallEnvironment): InstallController {
  const controller = createInstallController(env);
  controllers.push(controller);
  return controller;
}

afterEach(() => {
  cleanup();
  for (const controller of controllers.splice(0)) {
    controller.dispose();
  }
  vi.restoreAllMocks();
});

describe('instalación: detección de iOS', () => {
  it('reconoce iPhone, iPad e iPod, y el iPad que se presenta como Mac con pantalla táctil', () => {
    const base = { platform: '', maxTouchPoints: 0 };
    expect(isIosDevice({ ...base, userAgent: IPHONE_UA })).toBe(true);
    expect(isIosDevice({ ...base, userAgent: 'Mozilla/5.0 (iPad; CPU OS 17_5 like Mac OS X)' })).toBe(true);
    expect(isIosDevice({ ...base, userAgent: 'Mozilla/5.0 (iPod touch; CPU iPhone OS 15_0)' })).toBe(true);
    expect(isIosDevice({ userAgent: MAC_UA, platform: 'MacIntel', maxTouchPoints: 5 })).toBe(true);
  });

  it('no confunde Android ni un Mac de escritorio con iOS', () => {
    expect(isIosDevice({ userAgent: ANDROID_UA, platform: 'Linux armv8l', maxTouchPoints: 5 })).toBe(false);
    expect(isIosDevice({ userAgent: MAC_UA, platform: 'MacIntel', maxTouchPoints: 0 })).toBe(false);
  });
});

describe('instalación: controlador', () => {
  it('sin el evento del navegador no ofrece nada', () => {
    const { env } = makeEnv();

    expect(makeController(env).getSnapshot().mode).toBe('none');
  });

  it('con beforeinstallprompt ofrece instalar y cancela el aviso automático del navegador', () => {
    const { env, target } = makeEnv();
    const controller = makeController(env);
    const event = installEvent();

    target.dispatchEvent(event);

    expect(event.defaultPrevented).toBe(true);
    expect(controller.getSnapshot().mode).toBe('prompt');
    // Diferido: todavía no se mostró el aviso del navegador.
    expect(event.prompt).not.toHaveBeenCalled();
  });

  it('instalar abre el aviso del navegador una vez y, si la persona acepta, se oculta sin guardar un descarte', async () => {
    const { env, target, store } = makeEnv();
    const controller = makeController(env);
    const event = installEvent('accepted');
    target.dispatchEvent(event);

    await controller.install();

    expect(event.prompt).toHaveBeenCalledTimes(1);
    expect(controller.getSnapshot().mode).toBe('none');
    expect(store.has(INSTALL_DISMISSED_KEY)).toBe(false);

    // El evento solo sirve una vez: repetir no lo vuelve a usar.
    await controller.install();
    expect(event.prompt).toHaveBeenCalledTimes(1);
  });

  it('si la persona rechaza el aviso del navegador, se oculta y se recuerda el descarte', async () => {
    const { env, target, store } = makeEnv();
    const controller = makeController(env);
    target.dispatchEvent(installEvent('dismissed'));

    await controller.install();

    expect(controller.getSnapshot().mode).toBe('none');
    expect(store.get(INSTALL_DISMISSED_KEY)).toBe(String(NOW));
  });

  it('«descartar» oculta la oferta y la recuerda, y no insiste aunque el navegador dispare el evento otra vez', () => {
    const { env, target, store } = makeEnv();
    const controller = makeController(env);
    target.dispatchEvent(installEvent());

    controller.dismiss();
    expect(controller.getSnapshot().mode).toBe('none');
    expect(store.get(INSTALL_DISMISSED_KEY)).toBe(String(NOW));

    target.dispatchEvent(installEvent());
    expect(controller.getSnapshot().mode).toBe('none');
  });

  it('el descarte se recuerda en la próxima visita', () => {
    const first = makeEnv();
    const controller = makeController(first.env);
    first.target.dispatchEvent(installEvent());
    controller.dismiss();

    const nextVisit = makeEnv({}, first.store);
    const next = makeController(nextVisit.env);
    nextVisit.target.dispatchEvent(installEvent());

    expect(next.getSnapshot().mode).toBe('none');
  });

  it('el descarte se olvida a los 90 días y entonces se vuelve a ofrecer, una vez', () => {
    const first = makeEnv();
    makeController(first.env).dismiss();

    const within = makeEnv({}, first.store);
    within.clock.now = NOW + INSTALL_DISMISS_MEMORY_MS - DAY;
    const stillHidden = makeController(within.env);
    within.target.dispatchEvent(installEvent());
    expect(stillHidden.getSnapshot().mode).toBe('none');

    const after = makeEnv({}, first.store);
    after.clock.now = NOW + INSTALL_DISMISS_MEMORY_MS + DAY;
    const offeredAgain = makeController(after.env);
    after.target.dispatchEvent(installEvent());
    expect(INSTALL_DISMISS_MEMORY_MS).toBe(90 * DAY);
    expect(offeredAgain.getSnapshot().mode).toBe('prompt');
  });

  it('al instalarse (appinstalled) se oculta', () => {
    const { env, target } = makeEnv();
    const controller = makeController(env);
    target.dispatchEvent(installEvent());
    expect(controller.getSnapshot().mode).toBe('prompt');

    target.dispatchEvent(new Event('appinstalled'));

    expect(controller.getSnapshot().mode).toBe('none');
  });

  it('si la aplicación ya corre instalada no ofrece nada, ni con el evento ni en iOS', () => {
    const standalone = makeEnv({ isStandalone: () => true });
    const controller = makeController(standalone.env);
    standalone.target.dispatchEvent(installEvent());
    expect(controller.getSnapshot().mode).toBe('none');

    const ios = makeEnv({ userAgent: IPHONE_UA, platform: 'iPhone', isStandalone: () => true });
    expect(makeController(ios.env).getSnapshot().mode).toBe('none');
  });

  it('en iOS, que no tiene el evento, muestra la instrucción; el descarte también se recuerda', () => {
    const first = makeEnv({ userAgent: IPHONE_UA, platform: 'iPhone' });
    const controller = makeController(first.env);
    expect(controller.getSnapshot().mode).toBe('ios');

    controller.dismiss();
    expect(controller.getSnapshot().mode).toBe('none');

    const nextVisit = makeEnv({ userAgent: IPHONE_UA, platform: 'iPhone' }, first.store);
    expect(makeController(nextVisit.env).getSnapshot().mode).toBe('none');
  });

  it('en Android o escritorio sin el evento (p. ej. Firefox) no muestra la instrucción de iOS', () => {
    expect(makeController(makeEnv().env).getSnapshot().mode).toBe('none');
    const mac = makeEnv({ userAgent: MAC_UA, platform: 'MacIntel', maxTouchPoints: 0 });
    expect(makeController(mac.env).getSnapshot().mode).toBe('none');
  });

  it('avisa a quien escucha solo cuando cambia lo que hay que mostrar, y se puede dejar de escuchar', () => {
    const { env, target } = makeEnv();
    const controller = makeController(env);
    const listener = vi.fn();
    const unsubscribe = controller.subscribe(listener);
    const before = controller.getSnapshot();

    target.dispatchEvent(installEvent());
    expect(listener).toHaveBeenCalledTimes(1);
    expect(controller.getSnapshot()).not.toBe(before);

    // Otro evento con el mismo resultado no cambia nada: misma foto, ningún aviso.
    const sameSnapshot = controller.getSnapshot();
    target.dispatchEvent(installEvent());
    expect(controller.getSnapshot()).toBe(sameSnapshot);
    expect(listener).toHaveBeenCalledTimes(1);

    unsubscribe();
    controller.dismiss();
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it('sin almacenamiento (modo privado) o con uno que falla, el descarte vale mientras la página siga abierta', () => {
    const none = makeEnv({ storage: null });
    const withoutStorage = makeController(none.env);
    none.target.dispatchEvent(installEvent());
    withoutStorage.dismiss();
    expect(withoutStorage.getSnapshot().mode).toBe('none');

    const broken = makeEnv({
      storage: {
        getItem: () => {
          throw new Error('SecurityError');
        },
        setItem: () => {
          throw new Error('QuotaExceededError');
        },
      },
    });
    const failing = makeController(broken.env);
    broken.target.dispatchEvent(installEvent());
    expect(failing.getSnapshot().mode).toBe('prompt');
    failing.dismiss();
    expect(failing.getSnapshot().mode).toBe('none');
  });

  it('dispose deja de escuchar al navegador', () => {
    const { env, target } = makeEnv();
    const controller = createInstallController(env);

    controller.dispose();
    target.dispatchEvent(installEvent());

    expect(controller.getSnapshot().mode).toBe('none');
  });
});

describe('InstallPrompt: lo que ve la persona', () => {
  let handles: TestEnv;

  beforeEach(() => {
    handles = makeEnv();
  });

  it('no ocupa lugar mientras el navegador no diga que se puede instalar', () => {
    const { container } = render(<InstallPrompt controller={makeController(handles.env)} />);

    expect(container.innerHTML).toBe('');
  });

  it('muestra «Instalar BienestarPro» cuando llega el evento, aunque sea después de pintar la pantalla', () => {
    render(<InstallPrompt controller={makeController(handles.env)} />);
    expect(screen.queryByRole('button', { name: 'Instalar BienestarPro' })).toBeNull();

    act(() => {
      handles.target.dispatchEvent(installEvent());
    });

    const region = screen.getByRole('region', { name: 'Instalar BienestarPro' });
    const button = screen.getByRole('button', { name: 'Instalar BienestarPro' });
    expect(region.contains(button)).toBe(true);
    // 48 px de alto: la clase .btn los define (ver config/pwa.test.ts, «estilos»).
    expect(button.classList.contains('btn')).toBe(true);
    expect(screen.getByRole('button', { name: 'Ahora no' }).classList.contains('btn')).toBe(true);
    expect(region.textContent).toContain('Instala BienestarPro en este dispositivo para abrirla más rápido.');
  });

  it('tocar «Instalar BienestarPro» abre el aviso del navegador y, al aceptar, desaparece', async () => {
    render(<InstallPrompt controller={makeController(handles.env)} />);
    const event = installEvent('accepted');
    act(() => {
      handles.target.dispatchEvent(event);
    });

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Instalar BienestarPro' }));
    });

    expect(event.prompt).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('region', { name: 'Instalar BienestarPro' })).toBeNull();
  });

  it('«Ahora no» oculta la oferta y la recuerda', () => {
    render(<InstallPrompt controller={makeController(handles.env)} />);
    act(() => {
      handles.target.dispatchEvent(installEvent());
    });

    fireEvent.click(screen.getByRole('button', { name: 'Ahora no' }));

    expect(screen.queryByRole('button', { name: 'Instalar BienestarPro' })).toBeNull();
    expect(handles.store.get(INSTALL_DISMISSED_KEY)).toBe(String(NOW));
  });

  it('en iOS muestra la instrucción en español simple, sin botón de instalar, y se puede cerrar', () => {
    const ios = makeEnv({ userAgent: IPHONE_UA, platform: 'iPhone' });
    render(<InstallPrompt controller={makeController(ios.env)} />);

    const region = screen.getByRole('region', { name: 'Instalar BienestarPro' });
    expect(region.textContent).toContain('Toca Compartir y luego Añadir a pantalla de inicio.');
    expect(screen.queryByRole('button', { name: 'Instalar BienestarPro' })).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Entendido' }));

    expect(screen.queryByRole('region', { name: 'Instalar BienestarPro' })).toBeNull();
    expect(ios.store.get(INSTALL_DISMISSED_KEY)).toBe(String(NOW));
  });
});
