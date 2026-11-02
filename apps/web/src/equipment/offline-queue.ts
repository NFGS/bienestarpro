import { ApiError, kioskEntry, kioskExit } from '../lib/api';
import { registerSignOutCleaner } from '../pwa/clear-app-caches';

export type QueuedOperation =
  | {
      id: string;
      kind: 'entry';
      createdAt: string;
      payload: Parameters<typeof kioskEntry>[1];
    }
  | {
      id: string;
      kind: 'exit';
      createdAt: string;
      payload: Parameters<typeof kioskExit>[1];
    };

const DB_NAME = 'bienestarpro-porteria';
const STORE = 'operaciones';
let memoryFallback: QueuedOperation[] = [];

function openDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  return new Promise((resolve) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => {
      request.result.createObjectStore(STORE, { keyPath: 'id' });
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => resolve(null);
  });
}

async function readAll(): Promise<QueuedOperation[]> {
  const db = await openDb();
  if (!db) return [...memoryFallback];
  return new Promise((resolve) => {
    const request = db.transaction(STORE, 'readonly').objectStore(STORE).getAll();
    request.onsuccess = () => resolve(request.result as QueuedOperation[]);
    request.onerror = () => resolve([]);
  });
}

async function put(operation: QueuedOperation): Promise<void> {
  const db = await openDb();
  if (!db) {
    memoryFallback.push(operation);
    return;
  }
  await new Promise<void>((resolve, reject) => {
    const request = db
      .transaction(STORE, 'readwrite')
      .objectStore(STORE)
      .put(operation);
    request.onsuccess = () => resolve();
    request.onerror = () => reject(request.error);
  });
}

async function remove(id: string): Promise<void> {
  const db = await openDb();
  if (!db) {
    memoryFallback = memoryFallback.filter((operation) => operation.id !== id);
    return;
  }
  await new Promise<void>((resolve) => {
    const request = db
      .transaction(STORE, 'readwrite')
      .objectStore(STORE)
      .delete(id);
    request.onsuccess = () => resolve();
    request.onerror = () => resolve();
  });
}

export async function clearEquipmentQueue(): Promise<void> {
  const db = await openDb();
  memoryFallback = [];
  if (!db) return;
  await new Promise<void>((resolve) => {
    const request = db.transaction(STORE, 'readwrite').objectStore(STORE).clear();
    request.onsuccess = () => resolve();
    request.onerror = () => resolve();
  });
}

registerSignOutCleaner(clearEquipmentQueue);

export async function queueOperation(
  operation: QueuedOperation,
): Promise<void> {
  await put(operation);
}

export async function queuedOperations(): Promise<QueuedOperation[]> {
  return readAll();
}

/** Envía lo pendiente. Un fallo de red conserva la operación para el próximo intento. */
export async function flushEquipmentQueue(token: string): Promise<{
  sent: number;
  pending: number;
  rejected: number;
}> {
  const operations = await readAll();
  let sent = 0;
  let rejected = 0;
  for (const operation of operations) {
    try {
      if (operation.kind === 'entry') {
        await kioskEntry(token, operation.payload);
      } else {
        await kioskExit(token, operation.payload);
      }
      await remove(operation.id);
      sent += 1;
    } catch (error) {
      // 4xx (salvo timeout/rate-limit) es un rechazo definitivo: reintentarlo para siempre
      // bloquearía la cola. Los fallos de red y 5xx sí se conservan.
      const permanent =
        error instanceof ApiError &&
        error.status !== undefined &&
        error.status >= 400 &&
        error.status < 500 &&
        error.status !== 408 &&
        error.status !== 429;
      if (permanent) {
        await remove(operation.id);
        rejected += 1;
      }
    }
  }
  return { sent, pending: (await readAll()).length, rejected };
}

export function newClientUuid(): string {
  const webCrypto = globalThis.crypto as Crypto | undefined;
  if (webCrypto?.randomUUID) {
    return webCrypto.randomUUID();
  }
  const bytes = new Uint8Array(16);
  if (webCrypto) {
    webCrypto.getRandomValues(bytes);
  } else {
    for (let index = 0; index < bytes.length; index += 1) {
      bytes[index] = Math.floor(Math.random() * 256);
    }
  }
  bytes[6] = (bytes[6]! & 0x0f) | 0x40;
  bytes[8] = (bytes[8]! & 0x3f) | 0x80;
  const hex = [...bytes].map((value) => value.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

/** Marca temporal para operaciones encoladas; se aísla para no llamar Date durante el render. */
export function nowIso(): string {
  return new Date().toISOString();
}
