import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  clearEquipmentQueue,
  flushEquipmentQueue,
  newClientUuid,
  queueOperation,
  queuedOperations,
} from './offline-queue';
import { installApiMock } from '../test/api-mock';

afterEach(async () => {
  await clearEquipmentQueue();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('cola offline de portería', () => {
  it('guarda una operación y la sincroniza con su UUID de cliente', async () => {
    const id = newClientUuid();
    const mock = installApiMock({
      'POST /api/equipment/kiosk/entry': {
        json: { visit: { id: 'v1' }, idempotent: false },
      },
    });
    await queueOperation({
      id,
      kind: 'entry',
      createdAt: '2026-11-02T00:00:00.000Z',
      payload: {
        serial: 'SN-1',
        ownerName: 'Ana',
        ownerDocument: '1001',
        ownerType: 'aprendiz',
        entryClientUuid: id,
      },
    });
    expect(await queuedOperations()).toHaveLength(1);

    const result = await flushEquipmentQueue('token');

    expect(result).toEqual({ sent: 1, pending: 0, rejected: 0 });
    expect(mock.callsTo('POST /api/equipment/kiosk/entry')).toHaveLength(1);
    expect(
      (mock.callsTo('POST /api/equipment/kiosk/entry')[0]!.body as { entryClientUuid: string })
        .entryClientUuid,
    ).toBe(id);
  });

  it('conserva la operación si la red falla', async () => {
    const id = newClientUuid();
    installApiMock({
      'POST /api/equipment/kiosk/entry': { networkError: true },
    });
    await queueOperation({
      id,
      kind: 'entry',
      createdAt: '2026-11-02T00:00:00.000Z',
      payload: {
        serial: 'SN-2',
        ownerName: 'Luis',
        ownerDocument: '1002',
        ownerType: 'visitante',
        entryClientUuid: id,
      },
    });

    const result = await flushEquipmentQueue('token');
    expect(result).toEqual({ sent: 0, pending: 1, rejected: 0 });
  });


  it('descarta un rechazo 4xx definitivo para no bloquear la cola', async () => {
    const id = newClientUuid();
    installApiMock({
      'POST /api/equipment/kiosk/entry': {
        status: 409,
        json: { code: 'equipment_already_inside', message: 'Ya está dentro' },
      },
    });
    await queueOperation({
      id,
      kind: 'entry',
      createdAt: '2026-11-02T00:00:00.000Z',
      payload: {
        serial: 'SN-3',
        ownerName: 'Eva',
        ownerDocument: '1003',
        ownerType: 'aprendiz',
        entryClientUuid: id,
      },
    });

    const result = await flushEquipmentQueue('token');
    expect(result).toEqual({ sent: 0, pending: 0, rejected: 1 });
  });
});
