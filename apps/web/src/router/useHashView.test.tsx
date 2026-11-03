import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { useHashView } from './useHashView';

type View = 'home' | 'users';
const parse = (hash: string): View | null =>
  hash === '#/usuarios' ? 'users' : hash === '#/inicio' ? 'home' : null;
const format = (view: View): string => (view === 'users' ? '/usuarios' : '/inicio');

function Probe() {
  const [view, setView] = useHashView<View>('home', parse, format);
  return (
    <div>
      <span>{view}</span>
      <button type="button" onClick={() => setView('users')}>Usuarios</button>
    </div>
  );
}

afterEach(() => {
  cleanup();
  window.history.replaceState({}, '', '/');
});

describe('router por hash', () => {
  it('inicia desde el hash y actualiza la URL sin recargar', () => {
    window.history.replaceState({}, '', '/#/usuarios');
    render(<Probe />);
    expect(screen.getByText('users')).toBeTruthy();
    act(() => {
      window.location.hash = '/inicio';
      window.dispatchEvent(new HashChangeEvent('hashchange'));
    });
    expect(screen.getByText('home')).toBeTruthy();
  });

  it('escribe el hash al navegar', () => {
    render(<Probe />);
    fireEvent.click(screen.getByRole('button', { name: 'Usuarios' }));
    expect(window.location.hash).toBe('#/usuarios');
    expect(screen.getByText('users')).toBeTruthy();
  });
});
