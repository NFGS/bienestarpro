import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import HomePage from '../pages/HomePage';
import LoginPage from '../pages/LoginPage';
import { installApiMock } from '../test/api-mock';
import { myModules, sessionUser } from '../test/fixtures';
import { renderWithModules } from '../test/render';
import type { BeforeInstallPromptEvent } from './install';

/**
 * El botón «Instalar BienestarPro» debe verse en la pantalla de inicio de sesión y en el inicio,
 * y solo cuando el navegador dispara `beforeinstallprompt`. Aquí se usa el controlador real de
 * la aplicación (el que escucha `window` desde que carga el módulo), no uno simulado.
 * El orden importa: la primera prueba corre antes de que llegue el evento.
 */

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function renderHome() {
  installApiMock({ 'GET /api/me/modules': { json: myModules({ enabled: [] }) } });
  return renderWithModules(
    <HomePage user={sessionUser('coordinacion')} onLogout={vi.fn()} onNavigate={vi.fn()} />,
  );
}

describe('ubicación del botón de instalación', () => {
  it('mientras el navegador no dispare beforeinstallprompt no aparece ni al iniciar sesión ni en el inicio', async () => {
    render(<LoginPage onAuthenticated={vi.fn()} />);
    expect(screen.queryByRole('button', { name: 'Instalar BienestarPro' })).toBeNull();
    cleanup();

    renderHome();
    await screen.findByRole('heading', { level: 1, name: 'Hola, Usuario coordinacion' });
    expect(screen.queryByRole('button', { name: 'Instalar BienestarPro' })).toBeNull();
  });

  it('cuando el navegador dispara beforeinstallprompt aparece en la pantalla de inicio de sesión y en el inicio', async () => {
    const event = Object.assign(new Event('beforeinstallprompt', { cancelable: true }), {
      prompt: vi.fn(() => Promise.resolve()),
      userChoice: Promise.resolve({ outcome: 'dismissed' as const, platform: 'web' }),
    }) as BeforeInstallPromptEvent;

    render(<LoginPage onAuthenticated={vi.fn()} />);
    act(() => {
      window.dispatchEvent(event);
    });
    expect(screen.getByRole('button', { name: 'Instalar BienestarPro' })).toBeTruthy();
    // El botón principal de la pantalla sigue siendo «Ingresar».
    expect(screen.getByRole('button', { name: 'Ingresar' })).toBeTruthy();
    cleanup();

    renderHome();
    await screen.findByRole('heading', { level: 1, name: 'Hola, Usuario coordinacion' });
    expect(screen.getByRole('button', { name: 'Instalar BienestarPro' })).toBeTruthy();
    expect(event.defaultPrevented).toBe(true);
  });
});
