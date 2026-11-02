import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { RegisterServiceWorkerOptions, ServiceWorkerHandle } from './register';
import UpdatePrompt from './UpdatePrompt';

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

/** Registro simulado: la prueba decide cuándo «llega» una versión nueva. */
function fakeRegistration() {
  let announce: () => void = () => undefined;
  const handle: ServiceWorkerHandle = { applyUpdate: vi.fn(), dispose: vi.fn() };
  const register = vi.fn((options: RegisterServiceWorkerOptions) => {
    announce = options.onUpdateReady;
    return handle;
  });
  return {
    register,
    handle,
    applyUpdate: handle.applyUpdate as ReturnType<typeof vi.fn>,
    dispose: handle.dispose as ReturnType<typeof vi.fn>,
    newVersionArrives: () => act(() => announce()),
  };
}

const TITLE = 'Hay una versión nueva de BienestarPro.';

describe('UpdatePrompt: registro', () => {
  it('registra el service worker al abrirse la aplicación en producción', () => {
    const { register } = fakeRegistration();

    render(<UpdatePrompt enabled register={register} />);

    expect(register).toHaveBeenCalledTimes(1);
  });

  it('en desarrollo (sin service worker) no registra nada', () => {
    const { register } = fakeRegistration();

    render(<UpdatePrompt enabled={false} register={register} />);

    expect(register).not.toHaveBeenCalled();
  });

  it('al cerrarse deja de escuchar los avisos', () => {
    const { register, dispose } = fakeRegistration();
    const { unmount } = render(<UpdatePrompt enabled register={register} />);

    unmount();

    expect(dispose).toHaveBeenCalledTimes(1);
  });
});

describe('UpdatePrompt: aviso de versión nueva', () => {
  it('existe una región de estado desde el principio, vacía, para que se anuncie al aparecer el aviso', () => {
    const { register } = fakeRegistration();

    render(<UpdatePrompt enabled register={register} />);

    const region = screen.getByRole('status');
    expect(region.textContent).toBe('');
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('al llegar una versión nueva anuncia un aviso claro, dentro de la región de estado, con el botón «Actualizar ahora»', () => {
    const { register, newVersionArrives } = fakeRegistration();
    render(<UpdatePrompt enabled register={register} />);

    newVersionArrives();

    const region = screen.getByRole('status');
    expect(region.textContent).toContain(TITLE);
    expect(region.textContent).toContain('Termina lo que estás haciendo');
    const button = screen.getByRole('button', { name: 'Actualizar ahora' });
    expect(region.contains(button)).toBe(true);
    // 48 px de alto: la clase .btn los define (ver config/pwa.test.ts, «estilos»).
    expect(button.classList.contains('btn')).toBe(true);
    // Un aviso, no un diálogo: no tapa la página ni atrapa el foco.
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('no actualiza ni recarga por su cuenta: espera a que la persona toque el botón', () => {
    const { register, applyUpdate, newVersionArrives } = fakeRegistration();
    render(<UpdatePrompt enabled register={register} />);

    newVersionArrives();

    expect(applyUpdate).not.toHaveBeenCalled();
  });

  it('no interrumpe un formulario: no roba el foco ni altera lo que la persona está escribiendo', () => {
    const { register, applyUpdate, newVersionArrives } = fakeRegistration();
    render(
      <>
        <form>
          <label htmlFor="nombre">Nombre</label>
          <input id="nombre" />
        </form>
        <UpdatePrompt enabled register={register} />
      </>,
    );
    const input = screen.getByLabelText('Nombre') as HTMLInputElement;
    input.focus();
    fireEvent.change(input, { target: { value: 'Ana Pérez' } });

    newVersionArrives();

    expect(screen.getByText(TITLE)).toBeTruthy();
    expect(document.activeElement).toBe(input);
    expect(input.value).toBe('Ana Pérez');
    expect(applyUpdate).not.toHaveBeenCalled();
  });

  it('«Actualizar ahora» aplica la actualización una sola vez y bloquea el botón mientras tanto', () => {
    const { register, applyUpdate, newVersionArrives } = fakeRegistration();
    render(<UpdatePrompt enabled register={register} />);
    newVersionArrives();

    fireEvent.click(screen.getByRole('button', { name: 'Actualizar ahora' }));

    expect(applyUpdate).toHaveBeenCalledTimes(1);
    const busy = screen.getByRole('button', { name: 'Actualizando…' }) as HTMLButtonElement;
    expect(busy.disabled).toBe(true);
    expect(busy.getAttribute('aria-busy')).toBe('true');
    fireEvent.click(busy);
    expect(applyUpdate).toHaveBeenCalledTimes(1);
    // Mientras se actualiza ya no se ofrece «Más tarde».
    expect(screen.queryByRole('button', { name: 'Más tarde' })).toBeNull();
  });

  it('«Más tarde» oculta el aviso sin actualizar, y vuelve a aparecer si la versión sigue en espera', () => {
    const { register, applyUpdate, newVersionArrives } = fakeRegistration();
    render(<UpdatePrompt enabled register={register} />);
    newVersionArrives();

    fireEvent.click(screen.getByRole('button', { name: 'Más tarde' }));

    expect(screen.queryByText(TITLE)).toBeNull();
    expect(screen.getByRole('status').textContent).toBe('');
    expect(applyUpdate).not.toHaveBeenCalled();

    newVersionArrives();
    expect(screen.getByText(TITLE)).toBeTruthy();
  });
});
