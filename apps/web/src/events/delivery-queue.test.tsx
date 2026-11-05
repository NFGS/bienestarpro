import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  clearDeliveryQueue,
  flushDeliveryQueue,
  pendingDeliveries,
  queueDelivery,
} from './delivery-queue';

const registerDelivery = vi.fn();

vi.mock('../lib/api', () => ({
  ApiError: class ApiError extends Error {
    status?: number;
    code?: string;
  },
  registerDelivery: (...args: unknown[]) => registerDelivery(...args),
}));

describe('cola offline de entregas', () => {
  beforeEach(async () => {
    await clearDeliveryQueue();
    registerDelivery.mockReset();
  });

  it('conserva una entrega sin red y la sincroniza al volver la conexión', async () => {
    await queueDelivery({
      id: '11111111-1111-4111-8111-111111111111',
      eventId: 'evento-1',
      qrToken: 'token-1',
      createdAt: new Date().toISOString(),
    });
    expect(await pendingDeliveries()).toHaveLength(1);

    registerDelivery.mockRejectedValueOnce(new TypeError('Failed to fetch'));
    expect((await flushDeliveryQueue('token')).pending).toBe(1);

    registerDelivery.mockResolvedValueOnce({ idempotent: false });
    const result = await flushDeliveryQueue('token');
    expect(result).toEqual({ sent: 1, pending: 0, rejected: 0 });
    expect(await pendingDeliveries()).toEqual([]);
  });
});
