import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { CenterRow, ModuleKey } from '../lib/api';
import { deferred, installApiMock } from '../test/api-mock';
import type { Reply, Routes } from '../test/api-mock';
import { AGRO, CCYT, centerModules, myModules } from '../test/fixtures';
import { renderWithModules } from '../test/render';
import CentersPage from './CentersPage';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

/** Módulos opcionales activos en el CCYT al empezar cada prueba. */
const BASE: ModuleKey[] = ['emergency_contacts', 'publications', 'surveys', 'meetings'];
const CCYT_NAME = 'Centro de Comercio y Turismo';

/** Respuesta del servidor a un cambio de módulo: la lista completa y si algo cambió. */
function putReply(centerId: string, enabled: ModuleKey[], changed = true): Reply {
  return { json: { ...centerModules(centerId, { enabled }), changed } };
}

interface SetupOptions {
  centers?: CenterRow[];
  /** Centro de la sesión que administra (el superadmin regional no tiene). */
  myCenterId?: string | null;
  routes?: Routes;
}

function setup({ centers = [CCYT, AGRO], myCenterId = null, routes = {} }: SetupOptions = {}) {
  const onBack = vi.fn();
  const mock = installApiMock({
    'GET /api/me/modules': { json: myModules({ enabled: [], centerId: myCenterId }) },
    'GET /api/centers': { json: centers },
    'GET /api/centers/c1/modules': { json: centerModules('c1', { enabled: BASE }) },
    'GET /api/centers/c2/modules': { json: centerModules('c2', { enabled: ['meetings'] }) },
    ...routes,
  });
  renderWithModules(<CentersPage token="token" onBack={onBack} />);
  return { mock, onBack };
}

async function renderList(options?: SetupOptions) {
  const result = setup(options);
  await screen.findByRole('button', { name: 'Nuevo centro' });
  return result;
}

async function openModules(centerName = CCYT_NAME) {
  fireEvent.click(screen.getByRole('button', { name: `Módulos de ${centerName}` }));
  await screen.findByRole('heading', { level: 2, name: `Módulos de ${centerName}` });
  await screen.findByRole('switch', { name: /Encuestas/ });
}

function switchOf(name: RegExp): HTMLElement {
  return screen.getByRole('switch', { name });
}

function fill(label: string | RegExp, value: string): void {
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
}

function primaryButtons(): number {
  return document.querySelectorAll('.btn--primary').length;
}

describe('CentersPage: lista', () => {
  it('lista los centros con nombre, código y región, ordenados por nombre', async () => {
    await renderList();

    expect(screen.getByRole('heading', { level: 2, name: 'Centros (2)' })).toBeTruthy();
    const rows = screen.getAllByRole('listitem');
    expect(rows).toHaveLength(2);
    expect(within(rows[0]!).getByText('Centro Agroindustrial', { selector: 'strong' })).toBeTruthy();
    expect(within(rows[0]!).getByText('Sin código')).toBeTruthy();
    expect(within(rows[1]!).getByText(CCYT_NAME, { selector: 'strong' })).toBeTruthy();
    expect(within(rows[1]!).getByText('Código CCYT')).toBeTruthy();
    expect(within(rows[1]!).getByText('Región: Quindío')).toBeTruthy();
  });

  it('muestra «Cargando centros…» mientras espera la lista', async () => {
    const pending = deferred<Reply>();
    setup({ routes: { 'GET /api/centers': () => pending.promise } });

    expect((await screen.findByText('Cargando centros…')).getAttribute('role')).toBe('status');
    expect(screen.queryByRole('button', { name: 'Nuevo centro' })).toBeNull();

    pending.resolve({ json: [CCYT] });
    expect(await screen.findByRole('button', { name: 'Nuevo centro' })).toBeTruthy();
  });

  it('sin centros no deja un vacío sin salida: explica y ofrece «Nuevo centro»', async () => {
    await renderList({ centers: [] });

    expect(
      screen.getByText('Aún no hay centros registrados. Crea el primero con «Nuevo centro».'),
    ).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Nuevo centro' })).toBeTruthy();
  });

  it('si no se puede cargar, avisa en español con «Reintentar» y la lista aparece al reintentar', async () => {
    const { mock } = setup({
      routes: { 'GET /api/centers': [{ networkError: true }, { json: [CCYT] }] },
    });

    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toContain('No pudimos cargar los centros.');
    expect(alert.textContent).not.toContain('Failed to fetch');
    expect(screen.queryByRole('button', { name: 'Nuevo centro' })).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Reintentar' }));

    expect(await screen.findByRole('button', { name: 'Nuevo centro' })).toBeTruthy();
    expect(mock.callsTo('GET /api/centers')).toHaveLength(2);
  });

  it('«Volver» regresa al inicio', async () => {
    const { onBack } = await renderList();

    fireEvent.click(screen.getByRole('button', { name: 'Volver' }));

    expect(onBack).toHaveBeenCalledTimes(1);
  });
});

describe('CentersPage: nuevo centro', () => {
  it('abre el formulario con la región «Quindío» y el foco en el título', async () => {
    await renderList();

    fireEvent.click(screen.getByRole('button', { name: 'Nuevo centro' }));

    const title = await screen.findByRole('heading', { level: 2, name: 'Nuevo centro' });
    expect(document.activeElement).toBe(title);
    expect((screen.getByLabelText('Región') as HTMLInputElement).value).toBe('Quindío');
    expect((screen.getByLabelText('Nombre del centro') as HTMLInputElement).value).toBe('');
    expect(screen.getByLabelText(/Código del centro/)).toBeTruthy();
  });

  it('valida el nombre y el código antes de enviar, con el foco en el primer error', async () => {
    const { mock } = await renderList();
    fireEvent.click(screen.getByRole('button', { name: 'Nuevo centro' }));

    fireEvent.click(await screen.findByRole('button', { name: 'Crear centro' }));

    const nameError = 'Escribe el nombre del centro, de 3 a 120 caracteres.';
    expect(screen.getByText(nameError)).toBeTruthy();
    const name = screen.getByLabelText('Nombre del centro');
    expect(name.getAttribute('aria-invalid')).toBe('true');
    expect(name.getAttribute('aria-describedby')).toBe('center-name-error');
    expect(document.activeElement).toBe(name);

    fill('Nombre del centro', 'Centro de Prueba');
    expect(screen.queryByText(nameError)).toBeNull();
    fill(/Código del centro/, 'AB CD');
    fireEvent.click(screen.getByRole('button', { name: 'Crear centro' }));

    const codeError =
      'Usa de 2 a 12 letras o números, sin espacios, tildes ni símbolos. Ejemplo: CCYT.';
    expect(screen.getByText(codeError)).toBeTruthy();
    const code = screen.getByLabelText(/Código del centro/);
    expect(code.getAttribute('aria-invalid')).toBe('true');
    expect(code.getAttribute('aria-describedby')).toContain('center-code-error');
    expect(document.activeElement).toBe(code);
    expect(mock.callsTo('POST /api/centers')).toHaveLength(0);
  });

  it.each([
    ['con un solo carácter', 'A'],
    ['con 13 caracteres', 'ABCDEFGHIJKLM'],
    ['con tilde', 'CÓDIGO'],
    ['con símbolos', 'CC-YT'],
  ])('rechaza un código %s', async (_caso, value) => {
    const { mock } = await renderList();
    fireEvent.click(screen.getByRole('button', { name: 'Nuevo centro' }));
    fill('Nombre del centro', 'Centro de Prueba');
    fill(/Código del centro/, value);

    fireEvent.click(await screen.findByRole('button', { name: 'Crear centro' }));

    expect(screen.getByText(/Usa de 2 a 12 letras o números/)).toBeTruthy();
    expect(mock.callsTo('POST /api/centers')).toHaveLength(0);
  });

  it('normaliza el código (sin espacios y en mayúsculas), lo crea y vuelve a la lista con aviso', async () => {
    const created: CenterRow = {
      id: 'c3',
      name: 'Centro de Prueba',
      region: 'Quindío',
      code: 'CCYT2',
      createdAt: '2026-10-30T00:00:00.000Z',
    };
    const { mock } = await renderList({ routes: { 'POST /api/centers': { json: created } } });
    fireEvent.click(screen.getByRole('button', { name: 'Nuevo centro' }));
    fill('Nombre del centro', '  Centro de Prueba ');
    fill(/Código del centro/, ' ccyt2 ');

    fireEvent.click(await screen.findByRole('button', { name: 'Crear centro' }));

    expect(await screen.findByText('Centro creado: Centro de Prueba.')).toBeTruthy();
    expect(mock.callsTo('POST /api/centers')[0]!.body).toEqual({
      name: 'Centro de Prueba',
      region: 'Quindío',
      code: 'CCYT2',
    });
    expect(screen.getByRole('heading', { level: 2, name: 'Centros (3)' })).toBeTruthy();
    expect(screen.getByText('Código CCYT2')).toBeTruthy();
  });

  it('sin código no envía el campo', async () => {
    const created: CenterRow = { ...AGRO, id: 'c3', name: 'Centro Nuevo' };
    const { mock } = await renderList({ routes: { 'POST /api/centers': { json: created } } });
    fireEvent.click(screen.getByRole('button', { name: 'Nuevo centro' }));
    fill('Nombre del centro', 'Centro Nuevo');

    fireEvent.click(await screen.findByRole('button', { name: 'Crear centro' }));

    await screen.findByText('Centro creado: Centro Nuevo.');
    const body = mock.callsTo('POST /api/centers')[0]!.body as Record<string, unknown>;
    expect(body).toEqual({ name: 'Centro Nuevo', region: 'Quindío' });
    expect('code' in body).toBe(false);
  });

  it('el 409 por código repetido se muestra en el campo del código, con el mensaje del servidor, y se puede corregir', async () => {
    const created: CenterRow = { ...AGRO, id: 'c3', name: 'Centro de Prueba', code: 'CCYT9' };
    const { mock } = await renderList({
      routes: {
        'POST /api/centers': [
          {
            status: 409,
            json: { statusCode: 409, message: 'Ya existe un centro con el código «CCYT».' },
          },
          { json: created },
        ],
      },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Nuevo centro' }));
    fill('Nombre del centro', 'Centro de Prueba');
    fill(/Código del centro/, 'ccyt');

    fireEvent.click(await screen.findByRole('button', { name: 'Crear centro' }));

    const message = await screen.findByText('Ya existe un centro con el código «CCYT».');
    expect(message.closest('[role="alert"]')).not.toBeNull();
    const code = screen.getByLabelText(/Código del centro/);
    expect(code.getAttribute('aria-invalid')).toBe('true');
    expect(document.activeElement).toBe(code);
    // Sigue en el formulario y se puede volver a intentar.
    expect(screen.getByRole('heading', { level: 2, name: 'Nuevo centro' })).toBeTruthy();
    expect((screen.getByRole('button', { name: 'Crear centro' }) as HTMLButtonElement).disabled).toBe(false);

    fill(/Código del centro/, 'CCYT9');
    fireEvent.click(screen.getByRole('button', { name: 'Crear centro' }));

    expect(await screen.findByText('Centro creado: Centro de Prueba.')).toBeTruthy();
    expect(mock.callsTo('POST /api/centers')).toHaveLength(2);
  });

  it('un fallo de red al guardar avisa en español y conserva lo escrito', async () => {
    await renderList({ routes: { 'POST /api/centers': { networkError: true } } });
    fireEvent.click(screen.getByRole('button', { name: 'Nuevo centro' }));
    fill('Nombre del centro', 'Centro de Prueba');

    fireEvent.click(await screen.findByRole('button', { name: 'Crear centro' }));

    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toContain(
      'No pudimos guardar el centro. Revisa la conexión e intenta de nuevo.',
    );
    expect(alert.textContent).not.toContain('Failed to fetch');
    expect((screen.getByLabelText('Nombre del centro') as HTMLInputElement).value).toBe(
      'Centro de Prueba',
    );
  });

  it('«Cancelar» vuelve a la lista sin guardar', async () => {
    const { mock } = await renderList();
    fireEvent.click(screen.getByRole('button', { name: 'Nuevo centro' }));
    fill('Nombre del centro', 'Centro de Prueba');

    fireEvent.click(await screen.findByRole('button', { name: 'Cancelar' }));

    expect(screen.getByRole('heading', { level: 2, name: 'Centros (2)' })).toBeTruthy();
    expect(mock.callsTo('POST /api/centers')).toHaveLength(0);
  });
});

describe('CentersPage: editar centro', () => {
  async function openEdit(name = CCYT_NAME) {
    fireEvent.click(screen.getByRole('button', { name: `Editar ${name}` }));
    await screen.findByRole('heading', { level: 2, name: 'Editar centro' });
  }

  it('precarga los datos y solo envía lo que cambió', async () => {
    const updated: CenterRow = { ...CCYT, name: 'Centro de Comercio, Turismo y Servicios' };
    const { mock } = await renderList({ routes: { 'PATCH /api/centers/c1': { json: updated } } });
    await openEdit();
    expect((screen.getByLabelText('Nombre del centro') as HTMLInputElement).value).toBe(CCYT_NAME);
    expect((screen.getByLabelText(/Código del centro/) as HTMLInputElement).value).toBe('CCYT');
    expect((screen.getByLabelText('Región') as HTMLInputElement).value).toBe('Quindío');

    fill('Nombre del centro', 'Centro de Comercio, Turismo y Servicios');
    fireEvent.click(screen.getByRole('button', { name: 'Guardar cambios' }));

    expect(
      await screen.findByText('Centro actualizado: Centro de Comercio, Turismo y Servicios.'),
    ).toBeTruthy();
    expect(mock.callsTo('PATCH /api/centers/c1')[0]!.body).toEqual({
      name: 'Centro de Comercio, Turismo y Servicios',
    });
    expect(
      screen.getByText('Centro de Comercio, Turismo y Servicios', { selector: 'strong' }),
    ).toBeTruthy();
  });

  it('cambia el código normalizado', async () => {
    const { mock } = await renderList({
      routes: { 'PATCH /api/centers/c1': { json: { ...CCYT, code: 'CCT' } } },
    });
    await openEdit();

    fill(/Código del centro/, ' cct ');
    fireEvent.click(screen.getByRole('button', { name: 'Guardar cambios' }));

    await screen.findByText(`Centro actualizado: ${CCYT_NAME}.`);
    expect(mock.callsTo('PATCH /api/centers/c1')[0]!.body).toEqual({ code: 'CCT' });
    expect(screen.getByText('Código CCT')).toBeTruthy();
  });

  it('vaciar el código lo quita (null)', async () => {
    const { mock } = await renderList({
      routes: { 'PATCH /api/centers/c1': { json: { ...CCYT, code: null } } },
    });
    await openEdit();

    fill(/Código del centro/, '');
    fireEvent.click(screen.getByRole('button', { name: 'Guardar cambios' }));

    await screen.findByText(`Centro actualizado: ${CCYT_NAME}.`);
    expect(mock.callsTo('PATCH /api/centers/c1')[0]!.body).toEqual({ code: null });
  });

  it('sin cambios no llama al servidor y lo dice', async () => {
    const { mock } = await renderList();
    await openEdit();

    fireEvent.click(screen.getByRole('button', { name: 'Guardar cambios' }));

    expect((await screen.findByRole('alert')).textContent).toContain('No hay cambios por guardar.');
    expect(mock.callsTo('PATCH /api/centers/c1')).toHaveLength(0);
  });

  it('el 409 por código repetido se muestra en el campo del código', async () => {
    await renderList({
      routes: {
        'PATCH /api/centers/c2': {
          status: 409,
          json: { statusCode: 409, message: 'Ya existe un centro con el código «CCYT».' },
        },
      },
    });
    await openEdit('Centro Agroindustrial');

    fill(/Código del centro/, 'ccyt');
    fireEvent.click(screen.getByRole('button', { name: 'Guardar cambios' }));

    expect(await screen.findByText('Ya existe un centro con el código «CCYT».')).toBeTruthy();
    expect(screen.getByLabelText(/Código del centro/).getAttribute('aria-invalid')).toBe('true');
    expect(screen.getByRole('heading', { level: 2, name: 'Editar centro' })).toBeTruthy();
  });
});

describe('CentersPage: módulos de un centro', () => {
  it('los módulos de núcleo van bloqueados con «Siempre activo» y sin interruptor', async () => {
    await renderList();
    await openModules();

    expect(screen.getAllByText('Siempre activo')).toHaveLength(3);
    for (const core of ['Administración', 'Fichas por jornada', 'Notificaciones']) {
      expect(screen.getByText(core)).toBeTruthy();
      expect(screen.queryByRole('switch', { name: new RegExp(core) })).toBeNull();
    }
    // Los demás (8 opcionales) sí tienen interruptor.
    expect(screen.getAllByRole('switch')).toHaveLength(8);
  });

  it('abre el panel con el foco en su título y un solo regreso: «Volver a los centros»', async () => {
    await renderList();
    await openModules();

    const title = screen.getByRole('heading', { level: 2, name: `Módulos de ${CCYT_NAME}` });
    expect(document.activeElement).toBe(title);
    expect(screen.queryByRole('button', { name: 'Volver' })).toBeNull();
    expect(screen.getAllByRole('button', { name: /^Volver/ })).toHaveLength(1);

    fireEvent.click(screen.getByRole('button', { name: 'Volver a los centros' }));

    const list = await screen.findByRole('heading', { level: 2, name: 'Centros (2)' });
    expect(document.activeElement).toBe(list);
  });

  it('los opcionales muestran «Activo» o «Inactivo» según el centro', async () => {
    await renderList();
    await openModules();

    const on = switchOf(/Encuestas/);
    expect(on.getAttribute('aria-checked')).toBe('true');
    expect(on.textContent).toContain('Activo');
    const off = switchOf(/Servicio de alimentación/);
    expect(off.getAttribute('aria-checked')).toBe('false');
    expect(off.textContent).toContain('Inactivo');
    expect((off as HTMLButtonElement).disabled).toBe(false);
  });

  it('los módulos no disponibles en la instalación se muestran deshabilitados y con su motivo', async () => {
    await renderList();
    await openModules();

    const notes = screen.getAllByText('No disponible en esta instalación');
    expect(notes).toHaveLength(3);
    for (const name of [/Informes/, /IA Local/, /Control de equipos/]) {
      const control = switchOf(name) as HTMLButtonElement;
      expect(control.disabled).toBe(true);
      expect(control.getAttribute('aria-checked')).toBe('false');
      const noteId = control.getAttribute('aria-describedby')!;
      expect(document.getElementById(noteId)!.textContent).toBe('No disponible en esta instalación');
    }
  });

  it('activar es inmediato: no pide confirmación y lo avisa', async () => {
    const { mock } = await renderList({
      routes: { 'PUT /api/centers/c1/modules/snacks': putReply('c1', [...BASE, 'snacks']) },
    });
    await openModules();

    fireEvent.click(switchOf(/Servicio de alimentación/));

    expect(screen.queryByRole('group')).toBeNull();
    expect(
      await screen.findByText(
        '«Servicio de alimentación (refrigerios)» quedó activo en Centro de Comercio y Turismo.',
      ),
    ).toBeTruthy();
    expect(mock.callsTo('PUT /api/centers/c1/modules/snacks')[0]!.body).toEqual({ enabled: true });
    const control = switchOf(/Servicio de alimentación/);
    expect(control.getAttribute('aria-checked')).toBe('true');
    expect(control.textContent).toContain('Activo');
    expect(document.activeElement).toBe(control);
  });

  it('desactivar pide confirmación en línea con el texto «los datos se conservan» y no llama hasta confirmar', async () => {
    const { mock } = await renderList();
    await openModules();

    fireEvent.click(switchOf(/Encuestas/));

    const group = screen.getByRole('group', { name: '¿Desactivar «Encuestas»?' });
    expect(
      within(group).getByText(
        'Al desactivar «Encuestas» en Centro de Comercio y Turismo, los datos se conservan y vuelven al activarlo.',
      ),
    ).toBeTruthy();
    expect(within(group).getByRole('button', { name: 'Cancelar' })).toBeTruthy();
    expect(within(group).getByRole('button', { name: 'Desactivar' })).toBeTruthy();
    expect(mock.callsTo('PUT /api/centers/c1/modules/surveys')).toHaveLength(0);
    // El interruptor sigue como estaba hasta confirmar.
    expect(switchOf(/Encuestas/).getAttribute('aria-checked')).toBe('true');
  });

  it('«Cancelar» cierra la confirmación sin cambiar nada y devuelve el foco al interruptor', async () => {
    const { mock } = await renderList();
    await openModules();
    fireEvent.click(switchOf(/Encuestas/));

    fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }));

    expect(screen.queryByRole('group')).toBeNull();
    expect(mock.callsTo('PUT /api/centers/c1/modules/surveys')).toHaveLength(0);
    expect(switchOf(/Encuestas/).getAttribute('aria-checked')).toBe('true');
    expect(document.activeElement).toBe(switchOf(/Encuestas/));
  });

  it('«Desactivar» guarda el cambio, lo avisa y deja el interruptor en «Inactivo»', async () => {
    const { mock } = await renderList({
      routes: {
        'PUT /api/centers/c1/modules/surveys': putReply(
          'c1',
          BASE.filter((key) => key !== 'surveys'),
        ),
      },
    });
    await openModules();
    fireEvent.click(switchOf(/Encuestas/));

    fireEvent.click(screen.getByRole('button', { name: 'Desactivar' }));

    expect(
      await screen.findByText(
        '«Encuestas» quedó inactivo en Centro de Comercio y Turismo. Los datos se conservan.',
      ),
    ).toBeTruthy();
    expect(mock.callsTo('PUT /api/centers/c1/modules/surveys')[0]!.body).toEqual({ enabled: false });
    const control = switchOf(/Encuestas/);
    expect(control.getAttribute('aria-checked')).toBe('false');
    expect(control.textContent).toContain('Inactivo');
    expect(screen.queryByRole('group')).toBeNull();
    expect(document.activeElement).toBe(control);
  });

  it('si el servidor dice que ya estaba en ese estado, lo informa sin alarmar', async () => {
    await renderList({
      routes: {
        'PUT /api/centers/c1/modules/snacks': putReply('c1', [...BASE, 'snacks'], false),
      },
    });
    await openModules();

    fireEvent.click(switchOf(/Servicio de alimentación/));

    expect(
      await screen.findByText(
        '«Servicio de alimentación (refrigerios)» ya estaba activo en Centro de Comercio y Turismo.',
      ),
    ).toBeTruthy();
  });

  describe('teclado', () => {
    it('al abrir la confirmación el foco queda en «Cancelar», la opción segura', async () => {
      await renderList();
      await openModules();

      fireEvent.click(switchOf(/Encuestas/));

      expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Cancelar' }));
    });

    it('Escape cierra la confirmación y devuelve el foco al interruptor', async () => {
      const { mock } = await renderList();
      await openModules();
      fireEvent.click(switchOf(/Encuestas/));

      fireEvent.keyDown(document.activeElement!, { key: 'Escape' });

      expect(screen.queryByRole('group')).toBeNull();
      expect(document.activeElement).toBe(switchOf(/Encuestas/));
      expect(mock.callsTo('PUT /api/centers/c1/modules/surveys')).toHaveLength(0);
    });

    it('Escape sin confirmación abierta no hace nada', async () => {
      await renderList();
      await openModules();
      const control = switchOf(/Encuestas/);
      control.focus();

      fireEvent.keyDown(control, { key: 'Escape' });

      expect(screen.queryByRole('group')).toBeNull();
      expect(control.getAttribute('aria-checked')).toBe('true');
    });

    it('todo es operable con teclado: botones nativos en orden interruptor → Cancelar → Desactivar', async () => {
      await renderList();
      await openModules();
      const control = switchOf(/Encuestas/);
      fireEvent.click(control);

      const cancel = screen.getByRole('button', { name: 'Cancelar' });
      const confirm = screen.getByRole('button', { name: 'Desactivar' });
      for (const element of [control, cancel, confirm]) {
        // Los botones nativos responden a Enter y Espacio sin código adicional.
        expect(element.tagName).toBe('BUTTON');
        expect(element.getAttribute('type')).toBe('button');
        expect(element.getAttribute('tabindex')).toBeNull();
      }
      expect(control.compareDocumentPosition(cancel) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
      expect(cancel.compareDocumentPosition(confirm) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    });

    it('volver a tocar el interruptor cierra la confirmación', async () => {
      await renderList();
      await openModules();
      fireEvent.click(switchOf(/Encuestas/));

      fireEvent.click(switchOf(/Encuestas/));

      expect(screen.queryByRole('group')).toBeNull();
    });
  });

  describe('errores y estados', () => {
    it('un 409 se traduce con el mensaje del servidor, sin códigos, y la lista se vuelve a pedir', async () => {
      const dependents =
        'No se puede desactivar «Noticias y campañas» porque «Boletines» depende de él.';
      const { mock } = await renderList({
        routes: {
          'PUT /api/centers/c1/modules/publications': {
            status: 409,
            json: {
              statusCode: 409,
              code: 'MODULE_DEPENDENTS_ACTIVE',
              module: 'publications',
              message: dependents,
              related: ['surveys'],
            },
          },
          'GET /api/centers/c1/modules': [
            { json: centerModules('c1', { enabled: BASE }) },
            {
              json: centerModules('c1', {
                enabled: BASE,
                overrides: {
                  publications: { canDisable: { allowed: false, reason: dependents } },
                },
              }),
            },
          ],
        },
      });
      await openModules();
      fireEvent.click(switchOf(/Noticias y campañas/));

      fireEvent.click(screen.getByRole('button', { name: 'Desactivar' }));

      const alert = await screen.findByRole('alert');
      expect(alert.textContent).toContain(dependents);
      expect(alert.textContent).not.toMatch(/MODULE_|409|related/);
      // El servidor aplicó una regla que la pantalla no conocía: se vuelve a pedir la lista…
      await waitFor(() => expect(mock.callsTo('GET /api/centers/c1/modules')).toHaveLength(2));
      // …y ahora el interruptor queda bloqueado con el motivo a la vista.
      await waitFor(() =>
        expect((switchOf(/Noticias y campañas/) as HTMLButtonElement).disabled).toBe(true),
      );
      expect(screen.getByText(dependents, { selector: '.module-row__note span' })).toBeTruthy();
      expect(switchOf(/Noticias y campañas/).getAttribute('aria-checked')).toBe('true');
    });

    it.each([
      ['MODULE_CORE', 'No se puede desactivar «Notificaciones» porque es un módulo núcleo y siempre debe estar activo.'],
      ['MODULE_NOT_AVAILABLE', 'No se puede activar «Servicio de alimentación (refrigerios)» porque este despliegue no lo incluye.'],
      ['MODULE_DEPENDENCY_INACTIVE', 'No se puede activar «Servicio de alimentación (refrigerios)» porque necesita que «Notificaciones» esté activo.'],
    ])('el rechazo %s muestra solo el mensaje en español', async (code, message) => {
      await renderList({
        routes: {
          'PUT /api/centers/c1/modules/snacks': {
            status: 409,
            json: { statusCode: 409, code, module: 'snacks', message, related: [] },
          },
        },
      });
      await openModules();

      fireEvent.click(switchOf(/Servicio de alimentación/));

      const alert = await screen.findByRole('alert');
      expect(alert.textContent).toContain(message);
      expect(alert.textContent).not.toContain(code);
    });

    it('un fallo de red al guardar avisa en español y deja el interruptor como estaba', async () => {
      const { mock } = await renderList({
        routes: { 'PUT /api/centers/c1/modules/snacks': { networkError: true } },
      });
      await openModules();

      fireEvent.click(switchOf(/Servicio de alimentación/));

      const alert = await screen.findByRole('alert');
      expect(alert.textContent).toContain(
        'No pudimos guardar el cambio. Revisa la conexión e intenta de nuevo.',
      );
      expect(alert.textContent).not.toContain('Failed to fetch');
      expect(switchOf(/Servicio de alimentación/).getAttribute('aria-checked')).toBe('false');
      // Sin una regla del servidor de por medio no hace falta volver a pedir la lista.
      expect(mock.callsTo('GET /api/centers/c1/modules')).toHaveLength(1);
    });

    it('mientras guarda lo anuncia en una región viva, marca el interruptor ocupado e ignora los demás', async () => {
      const saving = deferred<Reply>();
      const { mock } = await renderList({
        routes: { 'PUT /api/centers/c1/modules/snacks': () => saving.promise },
      });
      await openModules();

      fireEvent.click(switchOf(/Servicio de alimentación/));

      const live = screen.getByText('Guardando el cambio…').closest('[role="status"]')!;
      expect(live.getAttribute('aria-live')).toBe('polite');
      const busy = switchOf(/Servicio de alimentación/);
      expect(busy.getAttribute('aria-busy')).toBe('true');
      expect(busy.textContent).toContain('Guardando…');
      expect(switchOf(/Encuestas/).getAttribute('aria-disabled')).toBe('true');
      // Un segundo toque durante el guardado no abre nada ni envía otra petición.
      fireEvent.click(switchOf(/Encuestas/));
      expect(screen.queryByRole('group')).toBeNull();
      expect(mock.callsTo('PUT /api/centers/c1/modules/surveys')).toHaveLength(0);

      saving.resolve(putReply('c1', [...BASE, 'snacks']));

      const done = await screen.findByText(
        '«Servicio de alimentación (refrigerios)» quedó activo en Centro de Comercio y Turismo.',
      );
      expect(done.closest('[role="status"]')!.getAttribute('aria-live')).toBe('polite');
      expect(switchOf(/Servicio de alimentación/).getAttribute('aria-busy')).toBeNull();
      expect(switchOf(/Encuestas/).getAttribute('aria-disabled')).toBeNull();
    });

    it('muestra «Cargando…» mientras llegan los módulos y un error con «Reintentar» si fallan', async () => {
      const pending = deferred<Reply>();
      const { mock } = await renderList({
        routes: {
          'GET /api/centers/c1/modules': [
            () => pending.promise,
            { json: centerModules('c1', { enabled: BASE }) },
          ],
        },
      });

      fireEvent.click(screen.getByRole('button', { name: `Módulos de ${CCYT_NAME}` }));
      expect(await screen.findByText(`Cargando los módulos de ${CCYT_NAME}…`)).toBeTruthy();

      pending.resolve({ networkError: true });
      const alert = await screen.findByRole('alert');
      expect(alert.textContent).toContain('No pudimos cargar los módulos de este centro.');

      fireEvent.click(screen.getByRole('button', { name: 'Reintentar' }));
      expect(await screen.findByRole('switch', { name: /Encuestas/ })).toBeTruthy();
      expect(mock.callsTo('GET /api/centers/c1/modules')).toHaveLength(2);
    });

    it('si las reglas impiden el cambio, el interruptor se bloquea y el motivo queda a la vista', async () => {
      const reason =
        'No se puede desactivar «Contactos de emergencia» porque «Informes» depende de él.';
      await renderList({
        routes: {
          'GET /api/centers/c1/modules': {
            json: centerModules('c1', {
              enabled: BASE,
              overrides: {
                emergency_contacts: { canDisable: { allowed: false, reason } },
              },
            }),
          },
        },
      });
      await openModules();

      const control = switchOf(/Contactos de emergencia/) as HTMLButtonElement;
      expect(control.disabled).toBe(true);
      expect(control.getAttribute('aria-checked')).toBe('true');
      const noteId = control.getAttribute('aria-describedby')!;
      expect(document.getElementById(noteId)!.textContent).toBe(reason);
      fireEvent.click(control);
      expect(screen.queryByRole('group')).toBeNull();
    });
  });

  describe('el centro de quien administra', () => {
    it('si cambia los módulos de su propio centro vuelve a cargar su menú', async () => {
      const { mock } = await renderList({
        myCenterId: 'c1',
        routes: { 'PUT /api/centers/c1/modules/snacks': putReply('c1', [...BASE, 'snacks']) },
      });
      await openModules();
      expect(mock.callsTo('GET /api/me/modules')).toHaveLength(1);

      fireEvent.click(switchOf(/Servicio de alimentación/));

      await screen.findByText(/quedó activo en/);
      await waitFor(() => expect(mock.callsTo('GET /api/me/modules')).toHaveLength(2));
    });

    it('si cambia los de otro centro no toca su menú', async () => {
      const { mock } = await renderList({
        myCenterId: 'c1',
        routes: {
          'PUT /api/centers/c2/modules/snacks': putReply('c2', ['meetings', 'snacks']),
        },
      });
      await openModules('Centro Agroindustrial');

      fireEvent.click(switchOf(/Servicio de alimentación/));

      await screen.findByText(/quedó activo en Centro Agroindustrial/);
      expect(mock.callsTo('GET /api/me/modules')).toHaveLength(1);
    });

    it('si nada cambió (ya estaba así) tampoco recarga su menú', async () => {
      const { mock } = await renderList({
        myCenterId: 'c1',
        routes: {
          'PUT /api/centers/c1/modules/snacks': putReply('c1', [...BASE, 'snacks'], false),
        },
      });
      await openModules();

      fireEvent.click(switchOf(/Servicio de alimentación/));

      await screen.findByText(/ya estaba activo/);
      expect(mock.callsTo('GET /api/me/modules')).toHaveLength(1);
    });
  });
});

describe('CentersPage: una acción principal por pantalla', () => {
  it('cada pantalla tiene un solo botón principal', async () => {
    await renderList();
    expect(primaryButtons()).toBe(1); // «Nuevo centro»

    fireEvent.click(screen.getByRole('button', { name: 'Nuevo centro' }));
    await screen.findByRole('button', { name: 'Crear centro' });
    expect(primaryButtons()).toBe(1); // «Crear centro»

    fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }));
    fireEvent.click(await screen.findByRole('button', { name: `Editar ${CCYT_NAME}` }));
    await screen.findByRole('button', { name: 'Guardar cambios' });
    expect(primaryButtons()).toBe(1); // «Guardar cambios»

    fireEvent.click(screen.getByRole('button', { name: 'Volver a los centros' }));
    await openModules();
    expect(primaryButtons()).toBe(0); // los interruptores son las acciones

    fireEvent.click(switchOf(/Encuestas/));
    expect(primaryButtons()).toBe(1); // la confirmación: «Cancelar» es la opción segura
  });
});
