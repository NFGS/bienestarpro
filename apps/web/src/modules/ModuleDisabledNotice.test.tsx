import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import ModuleDisabledNotice from './ModuleDisabledNotice';

afterEach(() => {
  cleanup();
});

describe('ModuleDisabledNotice', () => {
  it('avisa con el nombre del módulo y ofrece una sola acción: volver al inicio', () => {
    const onBack = vi.fn();
    render(<ModuleDisabledNotice moduleName="Encuestas" onBack={onBack} />);

    const alert = screen.getByRole('alert');
    expect(alert.textContent).toContain('El módulo «Encuestas» no está activo para tu centro.');
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(
      'Este módulo no está activo',
    );

    const buttons = screen.getAllByRole('button');
    expect(buttons).toHaveLength(1);
    expect(buttons[0]!.textContent).toBe('Volver al inicio');
    // El foco queda en la única acción: Enter vuelve al inicio sin buscarla.
    expect(document.activeElement).toBe(buttons[0]);

    fireEvent.click(buttons[0]!);
    expect(onBack).toHaveBeenCalledTimes(1);
  });

  it('si no conoce el nombre usa un texto general', () => {
    render(<ModuleDisabledNotice moduleName={null} onBack={vi.fn()} />);

    expect(screen.getByRole('alert').textContent).toContain(
      'Este módulo no está activo para tu centro.',
    );
    expect(screen.queryByText(/«/)).toBeNull();
  });

  it('no habla de códigos ni de jerga técnica', () => {
    render(<ModuleDisabledNotice moduleName="Reuniones y agenda" onBack={vi.fn()} />);

    expect(document.body.textContent).not.toMatch(/MODULE_|403|API|token/i);
  });
});
