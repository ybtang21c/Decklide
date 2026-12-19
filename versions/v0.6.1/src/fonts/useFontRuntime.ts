import { useEffect, useSyncExternalStore } from 'react';
import {
  ensureFontRuntimeLoaded,
  getFontRuntimeSnapshot,
  subscribeFontRuntime,
} from './runtime';
import type { FontRuntimeSnapshot } from './runtime';

export function useFontRuntime(): FontRuntimeSnapshot {
  const snapshot = useSyncExternalStore(
    subscribeFontRuntime,
    getFontRuntimeSnapshot,
    getFontRuntimeSnapshot,
  );
  useEffect(() => {
    void ensureFontRuntimeLoaded();
  }, []);
  return snapshot;
}
