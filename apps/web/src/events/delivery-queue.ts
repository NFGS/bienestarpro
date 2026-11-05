import { ApiError, registerDelivery } from '../lib/api';
import { registerSignOutCleaner } from '../pwa/clear-app-caches';

interface QueuedDelivery {
  id: string;
  eventId: string;
  qrToken: string;
  createdAt: string;
}

const DB_NAME = 'bienestarpro-entregas';
const STORE = 'operaciones';
let memory: QueuedDelivery[] = [];

function openDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  return new Promise((resolve) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE, { keyPath: 'id' });
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => resolve(null);
  });
}

async function all(): Promise<QueuedDelivery[]> {
  const db = await openDb();
  if (!db) return [...memory];
  return new Promise((resolve) => {
    const request = db.transaction(STORE, 'readonly').objectStore(STORE).getAll();
    request.onsuccess = () => resolve(request.result as QueuedDelivery[]);
    request.onerror = () => resolve([]);
  });
}

export async function queueDelivery(item: QueuedDelivery): Promise<void> {
  const db = await openDb();
  if (!db) {
    memory.push(item);
    return;
  }
  await new Promise<void>((resolve, reject) => {
    const request = db.transaction(STORE, 'readwrite').objectStore(STORE).put(item);
    request.onsuccess = () => resolve();
    request.onerror = () => reject(request.error);
  });
}

async function remove(id: string): Promise<void> {
  const db = await openDb();
  if (!db) {
    memory = memory.filter((item) => item.id !== id);
    return;
  }
  await new Promise<void>((resolve) => {
    const request = db.transaction(STORE, 'readwrite').objectStore(STORE).delete(id);
    request.onsuccess = () => resolve();
    request.onerror = () => resolve();
  });
}

export async function clearDeliveryQueue(): Promise<void> {
  const db = await openDb();
  memory = [];
  if (!db) return;
  await new Promise<void>((resolve) => {
    const request = db.transaction(STORE, 'readwrite').objectStore(STORE).clear();
    request.onsuccess = () => resolve();
    request.onerror = () => resolve();
  });
}

registerSignOutCleaner(clearDeliveryQueue);

export async function pendingDeliveries(): Promise<QueuedDelivery[]> {
  return all();
}

export async function flushDeliveryQueue(token: string): Promise<{
  sent: number;
  pending: number;
  rejected: number;
}> {
  let sent = 0;
  let rejected = 0;
  for (const item of await all()) {
    try {
      await registerDelivery(token, item.eventId, {
        method: 'qr',
        qrToken: item.qrToken,
        clientUuid: item.id,
      });
      await remove(item.id);
      sent += 1;
    } catch (error) {
      const permanent =
        error instanceof ApiError &&
        error.status !== undefined &&
        error.status >= 400 &&
        error.status < 500 &&
        error.status !== 408 &&
        error.status !== 429;
      if (permanent) {
        await remove(item.id);
        rejected += 1;
      }
    }
  }
  return { sent, pending: (await all()).length, rejected };
}
