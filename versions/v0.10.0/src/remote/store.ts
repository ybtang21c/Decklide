/**
 * IndexedDB persistence for the FR-16 application-local remote resource
 * library. Only validated image records are stored here; user directories and
 * Markdown files are never touched.
 */

export const REMOTE_RESOURCE_DB_NAME = 'deckup.v0.10.0.remote-resources';
export const REMOTE_RESOURCE_STORE_NAME = 'resources';

export interface RemoteResourceRecord {
  /** Normalized absolute source URL; the cache key. */
  url: string;
  fileName: string;
  contentType: string;
  size: number;
  sha256: string;
  fetchedAt: number;
  blob: Blob;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isRemoteResourceRecord(value: unknown): value is RemoteResourceRecord {
  if (!isRecord(value)) return false;
  return (
    typeof value.url === 'string' &&
    /^https?:\/\//i.test(value.url) &&
    typeof value.fileName === 'string' &&
    typeof value.contentType === 'string' &&
    typeof value.size === 'number' &&
    Number.isFinite(value.size) &&
    value.size >= 0 &&
    typeof value.sha256 === 'string' &&
    typeof value.fetchedAt === 'number' &&
    Number.isFinite(value.fetchedAt) &&
    typeof Blob !== 'undefined' &&
    value.blob instanceof Blob
  );
}

function openRemoteStoreDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('当前环境不支持应用本地资源库（IndexedDB）'));
      return;
    }
    const request = indexedDB.open(REMOTE_RESOURCE_DB_NAME, 1);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(REMOTE_RESOURCE_STORE_NAME)) {
        db.createObjectStore(REMOTE_RESOURCE_STORE_NAME, { keyPath: 'url' });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () =>
      reject(request.error ?? new Error('无法打开远程资源本地资源库'));
    request.onblocked = () =>
      reject(new Error('远程资源本地资源库被其他标签页占用，请刷新页面后重试'));
  });
}

function requestResult<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () =>
      reject(request.error ?? new Error('远程资源本地资源库操作失败'));
  });
}

function transactionDone(transaction: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    transaction.oncomplete = () => resolve();
    transaction.onerror = () =>
      reject(transaction.error ?? new Error('远程资源本地资源库事务失败'));
    transaction.onabort = () =>
      reject(transaction.error ?? new Error('远程资源本地资源库事务被中止'));
  });
}

export async function listRemoteResourceRecords(): Promise<RemoteResourceRecord[]> {
  const db = await openRemoteStoreDb();
  try {
    const transaction = db.transaction(REMOTE_RESOURCE_STORE_NAME, 'readonly');
    const records = await requestResult(
      transaction.objectStore(REMOTE_RESOURCE_STORE_NAME).getAll(),
    );
    return (records as unknown[])
      .filter(isRemoteResourceRecord)
      .sort((a, b) => a.url.localeCompare(b.url));
  } finally {
    db.close();
  }
}

export async function getRemoteResourceRecord(
  url: string,
): Promise<RemoteResourceRecord | null> {
  const db = await openRemoteStoreDb();
  try {
    const transaction = db.transaction(REMOTE_RESOURCE_STORE_NAME, 'readonly');
    const record = await requestResult(
      transaction.objectStore(REMOTE_RESOURCE_STORE_NAME).get(url),
    );
    return isRemoteResourceRecord(record) ? record : null;
  } finally {
    db.close();
  }
}

export async function putRemoteResourceRecord(
  record: RemoteResourceRecord,
): Promise<void> {
  const db = await openRemoteStoreDb();
  try {
    const transaction = db.transaction(REMOTE_RESOURCE_STORE_NAME, 'readwrite');
    const done = transactionDone(transaction);
    transaction.objectStore(REMOTE_RESOURCE_STORE_NAME).put(record);
    await done;
  } catch (error) {
    if (error instanceof DOMException && error.name === 'QuotaExceededError') {
      throw new Error('应用本地资源库空间不足（浏览器配额已满），写入缓存失败');
    }
    throw error;
  } finally {
    db.close();
  }
}

export async function deleteRemoteResourceRecord(url: string): Promise<void> {
  const db = await openRemoteStoreDb();
  try {
    const transaction = db.transaction(REMOTE_RESOURCE_STORE_NAME, 'readwrite');
    const done = transactionDone(transaction);
    transaction.objectStore(REMOTE_RESOURCE_STORE_NAME).delete(url);
    await done;
  } finally {
    db.close();
  }
}

export async function clearRemoteResourceRecords(): Promise<void> {
  const db = await openRemoteStoreDb();
  try {
    const transaction = db.transaction(REMOTE_RESOURCE_STORE_NAME, 'readwrite');
    const done = transactionDone(transaction);
    transaction.objectStore(REMOTE_RESOURCE_STORE_NAME).clear();
    await done;
  } finally {
    db.close();
  }
}
