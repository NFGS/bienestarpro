import { HttpErrorResponse, provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { describe, it, expect, beforeEach } from 'vitest';
import { DeliveryQueue } from './delivery-queue';

const tick = () => new Promise((resolve) => setTimeout(resolve, 0));

describe('DeliveryQueue (sin IndexedDB: memoria)', () => {
  let queue: DeliveryQueue;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    queue = TestBed.inject(DeliveryQueue);
    http = TestBed.inject(HttpTestingController);
  });

  const item = (id: string) => ({ id, eventId: 'ev-1', qrToken: `qr-${id}`, createdAt: '2026-12-13T08:00:00Z' });

  it('envía lo pendiente y lo retira al confirmar', async () => {
    await queue.enqueue(item('a'));
    const pending = queue.flush();
    await tick();
    http.expectOne('/api/events/ev-1/deliveries').flush({ ok: true });
    const result = await pending;
    expect(result).toEqual({ sent: 1, pending: 0, rejected: 0 });
  });

  it('descarta un rechazo definitivo (4xx) y conserva un fallo de red', async () => {
    await queue.enqueue(item('b'));
    await queue.enqueue(item('c'));
    const pending = queue.flush();

    await tick();
    http.expectOne((r) => (r.body as { clientUuid: string }).clientUuid === 'b').flush(
      { message: 'QR no válido' },
      { status: 422, statusText: 'Unprocessable' },
    );
    await tick();
    http.expectOne((r) => (r.body as { clientUuid: string }).clientUuid === 'c').error(
      new ProgressEvent('error'),
    );

    const result = await pending;
    expect(result).toEqual({ sent: 0, pending: 1, rejected: 1 });
    expect((await queue.pending()).map((entry) => entry.id)).toEqual(['c']);
  });

  it('un 429 no es definitivo: se conserva para reintentar', async () => {
    await queue.enqueue(item('d'));
    const pending = queue.flush();
    await tick();
    http.expectOne('/api/events/ev-1/deliveries').flush(null, { status: 429, statusText: 'Too Many' });
    const result = await pending;
    expect(result.pending).toBe(1);
    expect(result.rejected).toBe(0);
  });

  it('clear vacía la cola', async () => {
    await queue.enqueue(item('e'));
    await queue.clear();
    expect(await queue.pending()).toEqual([]);
  });

  it('HttpErrorResponse se importa para tipar los fallos', () => {
    expect(new HttpErrorResponse({ status: 400 }).status).toBe(400);
  });
});
