import { cleanup, fireEvent, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ModuleKey } from '../lib/api';
import { installApiMock } from '../test/api-mock';
import { myModules, sessionUser } from '../test/fixtures';
import { renderWithModules } from '../test/render';
import HomePage from './HomePage';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const NONE_ACTIVE =
  'Tu centro aún no tiene módulos opcionales activos. Pide a tu coordinación que los active.';
const SUPERADMIN_NONE_ACTIVE =
  'Aún no hay módulos opcionales activos. Actívalos para cada centro desde «Centros».';
const ALL: ModuleKey[] = [
  'emergency_contacts',
  'publications',
  'surveys',
  'meetings',
  'snacks',
];

async function renderHome(role: string, enabled: ModuleKey[], centerId: string | null = 'c1') {
  installApiMock({ 'GET /api/me/modules': { json: myModules({ enabled, centerId }) } });
  const onNavigate = vi.fn();
  const onLogout = vi.fn();
  renderWithModules(
    <HomePage user={sessionUser(role, centerId)} onLogout={onLogout} onNavigate={onNavigate} />,
  );
  await screen.findByRole('heading', { level: 1, name: `Hola, Usuario ${role}` });
  return { onNavigate, onLogout };
}

/** Accesos del inicio, en el orden en que se ven (sin «Cerrar sesión»). */
function shortcuts(): string[] {
  return screen
    .getAllByRole('button')
    .map((button) => button.textContent ?? '')
    .filter((label) => label !== 'Cerrar sesión');
}

interface Case {
  nombre: string;
  role: string;
  enabled: ModuleKey[];
  centerId?: string | null;
  accesos: string[];
  mensaje?: string;
}

const MATRIX: Case[] = [
  {
    nombre: 'coordinación sin ningún módulo opcional: solo el núcleo y un mensaje útil',
    role: 'coordinacion',
    enabled: [],
    accesos: ['Preferencias', 'Fichas', 'Plantillas', 'Usuarios', 'Auditoría'],
    mensaje: NONE_ACTIVE,
  },
  {
    nombre: 'coordinación con todos los módulos activos: ve todo menos «Centros»',
    role: 'coordinacion',
    enabled: ALL,
    accesos: [
      'Preferencias',
      'Noticias',
      'Encuestas',
      'Reuniones',
      'Refrigerios',
      'Fichas',
      'Plantillas',
      'Usuarios',
      'Auditoría',
    ],
  },
  {
    nombre: 'coordinación con solo refrigerios: aparece «Refrigerios» y no los demás',
    role: 'coordinacion',
    enabled: ['snacks'],
    accesos: ['Preferencias', 'Refrigerios', 'Fichas', 'Plantillas', 'Usuarios', 'Auditoría'],
  },
  {
    nombre: 'coordinación con solo encuestas',
    role: 'coordinacion',
    enabled: ['surveys'],
    accesos: ['Preferencias', 'Encuestas', 'Fichas', 'Plantillas', 'Usuarios', 'Auditoría'],
  },
  {
    nombre: 'coordinación con solo contactos de emergencia: sin acceso propio, pero hay un módulo activo',
    role: 'coordinacion',
    enabled: ['emergency_contacts'],
    accesos: ['Preferencias', 'Fichas', 'Plantillas', 'Usuarios', 'Auditoría'],
  },
  {
    nombre: 'instructor con solo refrigerios',
    role: 'instructor',
    enabled: ['snacks'],
    accesos: ['Preferencias', 'Refrigerios', 'Fichas'],
  },
  {
    nombre: 'instructor sin módulos opcionales',
    role: 'instructor',
    enabled: [],
    accesos: ['Preferencias', 'Fichas'],
    mensaje: NONE_ACTIVE,
  },
  {
    nombre: 'auxiliar con todos los módulos',
    role: 'auxiliar',
    enabled: ALL,
    accesos: ['Preferencias', 'Noticias', 'Encuestas', 'Reuniones', 'Refrigerios', 'Fichas'],
  },
  {
    nombre: 'aprendiz con todos los módulos: sin refrigerios ni fichas (depende del rol)',
    role: 'aprendiz',
    enabled: ALL,
    accesos: ['Preferencias', 'Noticias', 'Encuestas', 'Reuniones'],
  },
  {
    nombre: 'aprendiz con solo refrigerios: el rol no lo ve y no se dice que falten módulos',
    role: 'aprendiz',
    enabled: ['snacks'],
    accesos: ['Preferencias'],
  },
  {
    nombre: 'aprendiz sin módulos opcionales',
    role: 'aprendiz',
    enabled: [],
    accesos: ['Preferencias'],
    mensaje: NONE_ACTIVE,
  },
  {
    nombre: 'superadmin con todos los módulos: además ve «Centros»',
    role: 'superadmin',
    enabled: ALL,
    centerId: null,
    accesos: [
      'Preferencias',
      'Noticias',
      'Encuestas',
      'Reuniones',
      'Refrigerios',
      'Fichas',
      'Plantillas',
      'Usuarios',
      'Auditoría',
      'Centros',
    ],
  },
  {
    nombre: 'superadmin sin módulos opcionales: mensaje que lo lleva a «Centros»',
    role: 'superadmin',
    enabled: [],
    centerId: null,
    accesos: ['Preferencias', 'Fichas', 'Plantillas', 'Usuarios', 'Auditoría', 'Centros'],
    mensaje: SUPERADMIN_NONE_ACTIVE,
  },
];

describe('HomePage: accesos según módulos activos y rol', () => {
  it.each(MATRIX)('$nombre', async ({ role, enabled, centerId, accesos, mensaje }) => {
    await renderHome(role, enabled, centerId);

    expect(shortcuts()).toEqual(accesos);
    if (mensaje) {
      expect(screen.getByText(mensaje)).toBeTruthy();
    } else {
      expect(screen.queryByText(NONE_ACTIVE)).toBeNull();
      expect(screen.queryByText(SUPERADMIN_NONE_ACTIVE)).toBeNull();
    }
    // Hallazgo L10: el texto de relleno ya no existe.
    expect(document.body.textContent).not.toContain(
      'Los módulos del piloto llegan en las siguientes rebanadas',
    );
  });

  it('con la carga de módulos fallida muestra solo el núcleo y no afirma que falten módulos', async () => {
    installApiMock({ 'GET /api/me/modules': { networkError: true } });
    renderWithModules(
      <HomePage user={sessionUser('coordinacion')} onLogout={vi.fn()} onNavigate={vi.fn()} />,
    );

    const alert = await screen.findByRole('alert');

    expect(alert.textContent).toContain('No pudimos cargar los módulos de tu centro.');
    expect(shortcuts().filter((label) => label !== 'Reintentar')).toEqual([
      'Preferencias',
      'Fichas',
      'Plantillas',
      'Usuarios',
      'Auditoría',
    ]);
    expect(screen.queryByText(NONE_ACTIVE)).toBeNull();
  });

  it('cada acceso lleva a su vista', async () => {
    const { onNavigate } = await renderHome('superadmin', ALL, null);

    for (const [label, view] of [
      ['Noticias', 'publications'],
      ['Encuestas', 'surveys'],
      ['Reuniones', 'meetings'],
      ['Refrigerios', 'events'],
      ['Fichas', 'groups'],
      ['Centros', 'centers'],
    ] as const) {
      fireEvent.click(screen.getByRole('button', { name: label }));
      expect(onNavigate).toHaveBeenLastCalledWith(view);
    }
  });

  it('«Cerrar sesión» avisa a la aplicación', async () => {
    const { onLogout } = await renderHome('aprendiz', ALL);

    fireEvent.click(screen.getByRole('button', { name: 'Cerrar sesión' }));

    expect(onLogout).toHaveBeenCalledTimes(1);
  });
});
