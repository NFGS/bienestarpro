import { Injectable, inject } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { DeliveryApi } from './delivery.api';

export interface QueuedDelivery {
  /** UUID del cliente: también es la clave de idempotencia del API (`clientUuid`). */
  id: string;
  eventId: string;
  qrToken: string;
  createdAt: string;
}

export interface FlushResult {
  sent: number;
  pending: number;
  rejected: number;
}

const DB_NAME = 'bienestarpro-entregas';
const STORE = 'operaciones';

/**
 * Cola de entregas sin conexión (RF de refrigerios offline). Guarda en IndexedDB; si el navegador
 * no tiene IndexedDB, usa memoria (se pierde al recargar, y así lo indica la interfaz).
 * Portada de `apps/web/src/events/delivery-queue.ts` (ADR-0023, fase 1).
 */
@Injectable({ providedIn: 'root' })
export class DeliveryQueue {
  private readonly api = inject(DeliveryApi);
  private memory: QueuedDelivery[] = [];

  async enqueue(item: QueuedDelivery): Promise<void> {
    const db = await openDb();
    if (!db) {
      this.memory.push(item);
      return;
    }
    await requestToPromise(db.transaction(STORE, 'readwrite').objectStore(STORE).put(item));
  }

  async pending(): Promise<QueuedDelivery[]> {
    const db = await openDb();
    if (!db) {
      return [...this.memory];
    }
    return (await requestToPromise(
      db.transaction(STORE, 'readonly').objectStore(STORE).getAll(),
    )) as QueuedDelivery[];
  }

  async clear(): Promise<void> {
    this.memory = [];
    const db = await openDb();
    if (!db) return;
    await requestToPromise(db.transaction(STORE, 'readwrite').objectStore(STORE).clear()).catch(
      () => undefined,
    );
  }

  /**
   * Envía lo pendiente. Un 4xx definitivo (salvo 408 y 429) descarta el elemento: el servidor ya
   * lo rechazó y reintentarlo no cambiaría nada. Un fallo de red lo deja para más tarde.
   */
  async flush(): Promise<FlushResult> {
    let sent = 0;
    let rejected = 0;
    for (const item of await this.pending()) {
      try {
        await this.api.register(item.eventId, {
          method: 'qr',
          qrToken: item.qrToken,
          clientUuid: item.id,
        });
        await this.remove(item.id);
        sent += 1;
      } catch (error) {
        if (isPermanentRejection(error)) {
          await this.remove(item.id);
          rejected += 1;
        }
      }
    }
    return { sent, pending: (await this.pending()).length, rejected };
  }

  private async remove(id: string): Promise<void> {
    this.memory = this.memory.filter((item) => item.id !== id);
    const db = await openDb();
    if (!db) return;
    await requestToPromise(db.transaction(STORE, 'readwrite').objectStore(STORE).delete(id)).catch(
      () => undefined,
    );
  }
}

function isPermanentRejection(error: unknown): boolean {
  return (
    error instanceof HttpErrorResponse &&
    error.status >= 400 &&
    error.status < 500 &&
    error.status !== 408 &&
    error.status !== 429
  );
}

function openDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  return new Promise((resolve) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE, { keyPath: 'id' });
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => resolve(null);
  });
}

function requestToPromise<T = unknown>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}
