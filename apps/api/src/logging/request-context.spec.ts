import { describe, expect, it } from 'vitest';
import {
  currentRequestId,
  resolveRequestId,
  runWithRequestContext,
} from './request-context';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

describe('resolveRequestId', () => {
  it('conserva un identificador recibido con formato seguro', () => {
    expect(resolveRequestId('abc-12345678')).toBe('abc-12345678');
    expect(resolveRequestId('3f2b8c1e-5d4a-4e7b-9a10-0c1d2e3f4a5b')).toBe('3f2b8c1e-5d4a-4e7b-9a10-0c1d2e3f4a5b');
    expect(resolveRequestId('trace:svc.1_ok-0001')).toBe('trace:svc.1_ok-0001');
  });

  it('usa la primera cabecera si llegan varias', () => {
    expect(resolveRequestId(['primero-0001', 'segundo-0002'])).toBe('primero-0001');
  });

  it('genera un UUID si falta', () => {
    expect(resolveRequestId(undefined)).toMatch(UUID);
    expect(resolveRequestId('')).toMatch(UUID);
    expect(resolveRequestId([])).toMatch(UUID);
  });

  it.each([
    ['con espacios', 'tiene espacios aqui'],
    ['con saltos de línea', 'linea1\nlinea2-extra'],
    ['demasiado corto', 'corto'],
    ['demasiado largo', 'a'.repeat(129)],
    ['con comillas', 'id"con"comillas-0001'],
    ['con inyección de JSON', 'x","level":"fatal'],
  ])('descarta un valor %s', (_caso, hostile) => {
    expect(resolveRequestId(hostile)).toMatch(UUID);
  });

  it('dos generados son distintos', () => {
    expect(resolveRequestId(undefined)).not.toBe(resolveRequestId(undefined));
  });
});

describe('contexto de petición', () => {
  it('fuera de una petición no hay identificador', () => {
    expect(currentRequestId()).toBeUndefined();
  });

  it('el identificador viaja por las continuaciones asíncronas', async () => {
    const seen = await runWithRequestContext({ reqId: 'req-contexto-0001' }, async () => {
      await new Promise((resolve) => setTimeout(resolve, 5));
      return currentRequestId();
    });
    expect(seen).toBe('req-contexto-0001');
    expect(currentRequestId()).toBeUndefined();
  });

  it('dos peticiones concurrentes no se mezclan', async () => {
    const run = (id: string, delay: number) =>
      runWithRequestContext({ reqId: id }, async () => {
        await new Promise((resolve) => setTimeout(resolve, delay));
        return currentRequestId();
      });
    expect(await Promise.all([run('req-a-00000001', 15), run('req-b-00000002', 1)])).toEqual([
      'req-a-00000001',
      'req-b-00000002',
    ]);
  });
});
