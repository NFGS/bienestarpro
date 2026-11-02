/**
 * Instalación de la PWA (ADR-0008 D5, RNF-12).
 *
 * El navegador avisa con `beforeinstallprompt` que la aplicación se puede instalar. Ese evento se
 * guarda diferido (se cancela su aviso automático) y solo se usa cuando la persona toca
 * «Instalar BienestarPro». En iOS no existe el evento: se muestra una instrucción breve.
 *
 * Nunca insiste: tras instalar o descartar, el aviso se oculta y el descarte se recuerda
 * `INSTALL_DISMISS_MEMORY_MS` (90 días). Todo el estado vive en este controlador, sin React, para
 * poder probarlo con un entorno simulado y para escuchar el evento desde el arranque (puede
 * llegar antes de que se pinte la pantalla de inicio).
 */

/** Evento no estándar que dispara Chromium cuando la aplicación se puede instalar. */
export interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  readonly userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

/** Qué debe mostrar la interfaz: nada, el botón de instalar o la instrucción para iOS. */
export type InstallMode = 'none' | 'prompt' | 'ios';

export interface InstallSnapshot {
  readonly mode: InstallMode;
}

/** Clave de `localStorage` donde se recuerda cuándo se descartó el aviso (solo una marca de tiempo). */
export const INSTALL_DISMISSED_KEY = 'bienestarpro.pwa.install-dismissed-at';

/** Cuánto se recuerda un descarte antes de volver a ofrecer la instalación. */
export const INSTALL_DISMISS_MEMORY_MS = 90 * 24 * 60 * 60 * 1000;

/** Todo lo que el controlador necesita del navegador, para poder simularlo en las pruebas. */
export interface InstallEnvironment {
  target: Pick<EventTarget, 'addEventListener' | 'removeEventListener'>;
  storage: Pick<Storage, 'getItem' | 'setItem'> | null;
  userAgent: string;
  platform: string;
  maxTouchPoints: number;
  /** `true` si la aplicación ya corre instalada (ventana propia, sin barra del navegador). */
  isStandalone: () => boolean;
  now: () => number;
}

export interface InstallController {
  subscribe: (listener: () => void) => () => void;
  getSnapshot: () => InstallSnapshot;
  /** Abre el aviso de instalación del navegador (solo con el modo `prompt`). */
  install: () => Promise<void>;
  /** Oculta el aviso y recuerda el descarte. */
  dismiss: () => void;
  /** Deja de escuchar los eventos del navegador. */
  dispose: () => void;
}

/** iPhone, iPad e iPod; los iPad recientes se identifican como Mac pero con pantalla táctil. */
export function isIosDevice(env: Pick<InstallEnvironment, 'userAgent' | 'platform' | 'maxTouchPoints'>): boolean {
  return (
    /iPad|iPhone|iPod/.test(env.userAgent) ||
    (env.platform === 'MacIntel' && env.maxTouchPoints > 1)
  );
}

function readDismissedAt(storage: InstallEnvironment['storage']): number | null {
  try {
    const raw = storage?.getItem(INSTALL_DISMISSED_KEY);
    if (!raw) {
      return null;
    }
    const value = Number(raw);
    return Number.isFinite(value) ? value : null;
  } catch {
    return null;
  }
}

export function createInstallController(env: InstallEnvironment): InstallController {
  let deferred: BeforeInstallPromptEvent | null = null;
  let installed = false;
  let dismissedAt = readDismissedAt(env.storage);
  const ios = isIosDevice(env);
  const listeners = new Set<() => void>();

  function computeMode(): InstallMode {
    if (installed || env.isStandalone()) {
      return 'none';
    }
    if (dismissedAt !== null && env.now() - dismissedAt < INSTALL_DISMISS_MEMORY_MS) {
      return 'none';
    }
    if (deferred !== null) {
      return 'prompt';
    }
    return ios ? 'ios' : 'none';
  }

  let snapshot: InstallSnapshot = { mode: computeMode() };

  function update(): void {
    const mode = computeMode();
    if (mode === snapshot.mode) {
      return;
    }
    snapshot = { mode };
    for (const listener of [...listeners]) {
      listener();
    }
  }

  const onBeforeInstallPrompt = (event: Event): void => {
    // Se evita el aviso automático del navegador: la oferta la hace la interfaz, una sola vez.
    event.preventDefault();
    deferred = event as BeforeInstallPromptEvent;
    update();
  };
  const onAppInstalled = (): void => {
    installed = true;
    deferred = null;
    update();
  };

  env.target.addEventListener('beforeinstallprompt', onBeforeInstallPrompt);
  env.target.addEventListener('appinstalled', onAppInstalled);

  function dismiss(): void {
    dismissedAt = env.now();
    try {
      env.storage?.setItem(INSTALL_DISMISSED_KEY, String(dismissedAt));
    } catch {
      // Sin almacenamiento (modo privado): el descarte vale solo mientras la página siga abierta.
    }
    update();
  }

  async function install(): Promise<void> {
    const event = deferred;
    if (event === null) {
      return;
    }
    // Cada evento solo sirve una vez: se suelta antes de mostrar el aviso del navegador.
    deferred = null;
    try {
      await event.prompt();
      const { outcome } = await event.userChoice;
      if (outcome === 'accepted') {
        installed = true;
        update();
      } else {
        dismiss();
      }
    } catch {
      update();
    }
  }

  return {
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    getSnapshot: () => snapshot,
    install,
    dismiss,
    dispose() {
      env.target.removeEventListener('beforeinstallprompt', onBeforeInstallPrompt);
      env.target.removeEventListener('appinstalled', onAppInstalled);
      listeners.clear();
    },
  };
}

/** Entorno real del navegador. */
function browserEnvironment(): InstallEnvironment {
  let storage: Storage | null = null;
  try {
    storage = window.localStorage;
  } catch {
    storage = null;
  }
  return {
    target: window,
    storage,
    userAgent: navigator.userAgent,
    platform: navigator.platform,
    maxTouchPoints: navigator.maxTouchPoints ?? 0,
    isStandalone: () =>
      (typeof window.matchMedia === 'function' &&
        window.matchMedia('(display-mode: standalone)').matches) ||
      (navigator as Navigator & { standalone?: boolean }).standalone === true,
    now: () => Date.now(),
  };
}

/**
 * Controlador de la aplicación. Se crea al cargar el módulo (antes de pintar nada) para no
 * perder un `beforeinstallprompt` temprano.
 */
export const installController: InstallController = createInstallController(
  typeof window === 'undefined'
    ? {
        target: new EventTarget(),
        storage: null,
        userAgent: '',
        platform: '',
        maxTouchPoints: 0,
        isStandalone: () => false,
        now: () => Date.now(),
      }
    : browserEnvironment(),
);
