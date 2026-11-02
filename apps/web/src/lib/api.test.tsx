import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  ApiError,
  downloadSurveyCsv,
  listSurveys,
  listUsers,
  onModuleDisabled,
  setCenterModule,
} from './api';
import { installApiMock } from '../test/api-mock';

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const DISABLED_BODY = {
  statusCode: 403,
  code: 'MODULE_DISABLED',
  module: 'surveys',
  message: 'El módulo «Encuestas» no está activo para tu centro.',
};

async function failureOf(call: Promise<unknown>): Promise<ApiError> {
  try {
    await call;
  } catch (err) {
    expect(err).toBeInstanceOf(ApiError);
    return err as ApiError;
  }
  throw new Error('La llamada debía fallar.');
}

describe('ApiError', () => {
  it('conserva el estado, el código y el módulo que trae el cuerpo del 409', async () => {
    installApiMock({
      'PUT /api/centers/c1/modules/notifications': {
        status: 409,
        json: {
          statusCode: 409,
          code: 'MODULE_CORE',
          module: 'notifications',
          message: 'No se puede desactivar «Notificaciones» porque es un módulo núcleo.',
          related: [],
        },
      },
    });

    const error = await failureOf(setCenterModule('t', 'c1', 'notifications', false));

    expect(error.status).toBe(409);
    expect(error.code).toBe('MODULE_CORE');
    expect(error.module).toBe('notifications');
    expect(error.message).toBe(
      'No se puede desactivar «Notificaciones» porque es un módulo núcleo.',
    );
  });

  it('sin cuerpo JSON conserva el mensaje genérico y el estado', async () => {
    installApiMock({ 'GET /api/users': { status: 500 } });

    const error = await failureOf(listUsers('t'));

    expect(error.message).toBe('No se pudo completar la solicitud.');
    expect(error.status).toBe(500);
    expect(error.code).toBeUndefined();
    expect(error.module).toBeUndefined();
  });

  it('los usos anteriores siguen funcionando: mensaje y código sin detalles', () => {
    const error = new ApiError('Hace falta el segundo factor.', 'totp_required');

    expect(error.code).toBe('totp_required');
    expect(error.status).toBeUndefined();
    expect(error.module).toBeUndefined();
  });
});

describe('onModuleDisabled', () => {
  it('avisa una vez con el módulo y el mensaje cuando cualquier llamada recibe MODULE_DISABLED', async () => {
    installApiMock({ 'GET /api/surveys': { status: 403, json: DISABLED_BODY } });
    const listener = vi.fn();
    const unsubscribe = onModuleDisabled(listener);

    const error = await failureOf(listSurveys('t'));
    unsubscribe();

    expect(error.code).toBe('MODULE_DISABLED');
    expect(listener).toHaveBeenCalledTimes(1);
    expect(listener).toHaveBeenCalledWith({
      module: 'surveys',
      message: 'El módulo «Encuestas» no está activo para tu centro.',
    });
  });

  it('deja de avisar cuando el oyente se da de baja', async () => {
    installApiMock({ 'GET /api/surveys': { status: 403, json: DISABLED_BODY } });
    const listener = vi.fn();
    onModuleDisabled(listener)();

    await failureOf(listSurveys('t'));

    expect(listener).not.toHaveBeenCalled();
  });

  it('no avisa en otros rechazos: 403 por permisos ni 409 de reglas de módulos', async () => {
    installApiMock({
      'GET /api/users': {
        status: 403,
        json: { statusCode: 403, message: 'No tienes permisos para esta acción' },
      },
      'PUT /api/centers/c1/modules/surveys': {
        status: 409,
        json: { statusCode: 409, code: 'MODULE_NOT_AVAILABLE', module: 'surveys', message: 'x' },
      },
    });
    const listener = vi.fn();
    const unsubscribe = onModuleDisabled(listener);

    await failureOf(listUsers('t'));
    await failureOf(setCenterModule('t', 'c1', 'surveys', true));
    unsubscribe();

    expect(listener).not.toHaveBeenCalled();
  });

  it('también avisa desde la descarga del CSV y conserva su mensaje propio', async () => {
    installApiMock({
      'GET /api/surveys/s1/results/export': { status: 403, json: DISABLED_BODY },
    });
    const listener = vi.fn();
    const unsubscribe = onModuleDisabled(listener);

    const error = await failureOf(downloadSurveyCsv('t', 's1'));
    unsubscribe();

    expect(error.message).toBe('No se pudo exportar el CSV de resultados.');
    expect(error.status).toBe(403);
    expect(error.code).toBe('MODULE_DISABLED');
    expect(listener).toHaveBeenCalledTimes(1);
  });
});
