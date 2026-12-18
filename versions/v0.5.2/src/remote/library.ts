import { useEffect, useSyncExternalStore } from 'react';
import {
  clearRemoteResourceRecords,
  deleteRemoteResourceRecord,
  listRemoteResourceRecords,
  type RemoteResourceRecord,
} from './store';

export interface CachedRemoteResource {
  url: string;
  fileName: string;
  contentType: string;
  size: number;
  sha256: string;
  fetchedAt: number;
  blob: Blob;
  blobUrl: string;
}

export interface RemoteLibrarySnapshot {
  ready: boolean;
  error: string | null;
  revision: number;
  items: CachedRemoteResource[];
  byUrl: ReadonlyMap<string, CachedRemoteResource>;
  totalBytes: number;
}

const EMPTY_SNAPSHOT: RemoteLibrarySnapshot = {
  ready: false,
  error: null,
  revision: 0,
  items: [],
  byUrl: new Map(),
  totalBytes: 0,
};

let snapshot: RemoteLibrarySnapshot = EMPTY_SNAPSHOT;
let loadPromise: Promise<void> | null = null;
const subscribers = new Set<() => void>();
const objectUrls = new Map<string, { sha256: string; blobUrl: string }>();

function describeError(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function publish(next: RemoteLibrarySnapshot): void {
  snapshot = next;
  for (const subscriber of subscribers) subscriber();
}

function createObjectUrl(record: RemoteResourceRecord): string {
  return URL.createObjectURL(record.blob);
}

export function getRemoteResourceLibrarySnapshot(): RemoteLibrarySnapshot {
  return snapshot;
}

export function subscribeRemoteResourceLibrary(listener: () => void): () => void {
  subscribers.add(listener);
  return () => {
    subscribers.delete(listener);
  };
}

/** Read the IndexedDB library and remap blob URLs without any network access. */
export async function refreshRemoteResourceLibrary(): Promise<RemoteLibrarySnapshot> {
  try {
    const records = await listRemoteResourceRecords();
    const seen = new Set<string>();
    const items: CachedRemoteResource[] = [];
    for (const record of records) {
      seen.add(record.url);
      let cached = objectUrls.get(record.url);
      if (!cached || cached.sha256 !== record.sha256) {
        if (cached) URL.revokeObjectURL(cached.blobUrl);
        cached = { sha256: record.sha256, blobUrl: createObjectUrl(record) };
        objectUrls.set(record.url, cached);
      }
      items.push({ ...record, blobUrl: cached.blobUrl });
    }
    for (const [url, cached] of objectUrls) {
      if (seen.has(url)) continue;
      URL.revokeObjectURL(cached.blobUrl);
      objectUrls.delete(url);
    }
    const byUrl = new Map(items.map((item) => [item.url, item]));
    const totalBytes = items.reduce((total, item) => total + item.size, 0);
    publish({
      ready: true,
      error: null,
      revision: snapshot.revision + 1,
      items,
      byUrl,
      totalBytes,
    });
  } catch (error) {
    publish({
      ...snapshot,
      ready: true,
      error: describeError(error),
      revision: snapshot.revision + 1,
    });
  }
  return snapshot;
}

export function ensureRemoteResourceLibraryLoaded(): Promise<void> {
  if (snapshot.ready) return Promise.resolve();
  if (!loadPromise) {
    loadPromise = refreshRemoteResourceLibrary()
      .then(() => undefined)
      .finally(() => {
        loadPromise = null;
      });
  }
  return loadPromise;
}

export async function removeRemoteResourceFromLibrary(url: string): Promise<void> {
  await deleteRemoteResourceRecord(url);
  await refreshRemoteResourceLibrary();
}

export async function clearRemoteResourceLibrary(): Promise<void> {
  await clearRemoteResourceRecords();
  await refreshRemoteResourceLibrary();
}

export function useRemoteResourceLibrary(): RemoteLibrarySnapshot {
  const state = useSyncExternalStore(
    subscribeRemoteResourceLibrary,
    getRemoteResourceLibrarySnapshot,
    getRemoteResourceLibrarySnapshot,
  );
  useEffect(() => {
    void ensureRemoteResourceLibraryLoaded();
  }, []);
  return state;
}
