import type { PickedDirectoryHandle } from './fsAccess';

export interface RecentWorkspace {
  id: string;
  name: string;
  dirHandle: PickedDirectoryHandle;
  lastDocumentPath: string;
  lastDocumentName: string;
  documentCount: number;
  lastOpenedAt: number;
}

interface StoredRecentWorkspaces {
  key: 'recent';
  entries: RecentWorkspace[];
}

const WORKSPACE_DB_NAME = 'deckup.v0.10.0.workspaces';
const WORKSPACE_STORE_NAME = 'state';

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isStoredWorkspace(value: unknown): value is RecentWorkspace {
  if (!isRecord(value)) return false;
  if (
    typeof value.id !== 'string' ||
    typeof value.name !== 'string' ||
    typeof value.lastDocumentPath !== 'string' ||
    typeof value.lastDocumentName !== 'string' ||
    typeof value.documentCount !== 'number' ||
    typeof value.lastOpenedAt !== 'number'
  ) {
    return false;
  }
  return (
    isRecord(value.dirHandle) &&
    value.dirHandle.kind === 'directory' &&
    typeof value.dirHandle.name === 'string' &&
    typeof value.dirHandle.values === 'function'
  );
}

function openWorkspaceDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('当前环境不支持最近工作区存储'));
      return;
    }
    const request = indexedDB.open(WORKSPACE_DB_NAME, 1);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(WORKSPACE_STORE_NAME)) {
        db.createObjectStore(WORKSPACE_STORE_NAME, { keyPath: 'key' });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () =>
      reject(request.error ?? new Error('无法打开最近工作区存储'));
  });
}

export async function loadRecentWorkspaces(): Promise<RecentWorkspace[]> {
  const db = await openWorkspaceDb();
  try {
    const result = await new Promise<unknown>((resolve, reject) => {
      const tx = db.transaction(WORKSPACE_STORE_NAME, 'readonly');
      const request = tx.objectStore(WORKSPACE_STORE_NAME).get('recent');
      request.onsuccess = () => resolve(request.result);
      request.onerror = () =>
        reject(request.error ?? new Error('读取最近工作区失败'));
    });
    if (!isRecord(result) || !Array.isArray(result.entries)) return [];
    return result.entries.filter(isStoredWorkspace).slice(0, 12);
  } finally {
    db.close();
  }
}

export async function saveRecentWorkspaces(
  entries: RecentWorkspace[],
): Promise<void> {
  const clean = entries.filter(isStoredWorkspace).slice(0, 12);
  const db = await openWorkspaceDb();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(WORKSPACE_STORE_NAME, 'readwrite');
      const payload: StoredRecentWorkspaces = { key: 'recent', entries: clean };
      tx.objectStore(WORKSPACE_STORE_NAME).put(payload);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error('保存最近工作区失败'));
      tx.onabort = () => reject(tx.error ?? new Error('保存最近工作区被中止'));
    });
  } finally {
    db.close();
  }
}

export async function clearRecentWorkspaces(): Promise<void> {
  const db = await openWorkspaceDb();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(WORKSPACE_STORE_NAME, 'readwrite');
      tx.objectStore(WORKSPACE_STORE_NAME).clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error('清除最近工作区失败'));
      tx.onabort = () => reject(tx.error ?? new Error('清除最近工作区被中止'));
    });
  } finally {
    db.close();
  }
}

export function newWorkspaceId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `workspace-${Date.now()}-${Math.random().toString(36).slice(2)}`;
}
