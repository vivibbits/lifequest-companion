import type { PackKind } from './packs';

export interface LocalPack {
  kind: PackKind;
  file: Blob;
  filename: string;
}

function openLibrary(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open('lifequest-companion-packs', 1);
    request.onupgradeneeded = () => request.result.createObjectStore('active', { keyPath: 'kind' });
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function accessLibrary<T>(mode: IDBTransactionMode, operation: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const database = await openLibrary();
  try {
    return await new Promise<T>((resolve, reject) => {
      const transaction = database.transaction('active', mode);
      const request = operation(transaction.objectStore('active'));
      transaction.oncomplete = () => resolve(request.result);
      transaction.onabort = () => reject(transaction.error ?? new Error('Could not update the local pack library.'));
    });
  } finally {
    database.close();
  }
}

export function readLocalPacks(): Promise<LocalPack[]> {
  return accessLibrary('readonly', store => store.getAll());
}

export function saveLocalPack(pack: LocalPack): Promise<IDBValidKey> {
  return accessLibrary('readwrite', store => store.put(pack));
}

export function removeLocalPack(kind: PackKind): Promise<undefined> {
  return accessLibrary('readwrite', store => store.delete(kind));
}

export function clearLocalPacks(): Promise<undefined> {
  return accessLibrary('readwrite', store => store.clear());
}

export async function importLocalPacks(packs: readonly LocalPack[]): Promise<void> {
  await accessLibrary('readwrite', store => {
    for (const pack of packs) store.put(pack);
    return store.count();
  });
}
