import { useEffect, useRef } from 'react';

export type ScreenWakeLockFailure = 'unsupported' | 'request-failed';

type WakeLockCapableNavigator = Navigator & {
  wakeLock?: {
    request(type: 'screen'): Promise<WakeLockSentinel>;
  };
};

/**
 * Hold a Screen Wake Lock for the lifetime of an active presentation.
 *
 * Screens must remain awake while slides are shown without input. The browser
 * automatically releases a screen lock when the page becomes hidden; the hook
 * therefore reacquires it whenever the document becomes visible again while
 * the presentation is still active. It releases on presentation end or unmount
 * and never changes OS screensaver/power preferences.
 */
export function useScreenWakeLock(
  active: boolean,
  onUnavailable?: (reason: ScreenWakeLockFailure) => void,
): void {
  const onUnavailableRef = useRef(onUnavailable);

  useEffect(() => {
    onUnavailableRef.current = onUnavailable;
  }, [onUnavailable]);

  useEffect(() => {
    if (!active) return;
    let cancelled = false;
    let sentinel: WakeLockSentinel | null = null;
    let pending = false;
    let failureReported = false;

    const reportFailure = (reason: ScreenWakeLockFailure): void => {
      if (cancelled || failureReported) return;
      failureReported = true;
      onUnavailableRef.current?.(reason);
    };

    const release = (lock: WakeLockSentinel): void => {
      void lock.release().catch(() => undefined);
    };

    const acquire = async (): Promise<void> => {
      if (cancelled || document.visibilityState !== 'visible') return;
      if (pending || (sentinel && !sentinel.released)) return;
      const wakeLock = (navigator as WakeLockCapableNavigator).wakeLock;
      if (!wakeLock || typeof wakeLock.request !== 'function') {
        reportFailure('unsupported');
        return;
      }
      pending = true;
      try {
        const next = await wakeLock.request('screen');
        if (cancelled) {
          release(next);
          return;
        }
        if (sentinel && !sentinel.released) release(sentinel);
        sentinel = next;
        next.addEventListener('release', () => {
          if (sentinel === next) sentinel = null;
        });
      } catch {
        reportFailure('request-failed');
      } finally {
        pending = false;
      }
    };

    const handleVisibilityChange = (): void => {
      if (document.visibilityState === 'visible') void acquire();
    };

    void acquire();
    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      cancelled = true;
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      if (sentinel && !sentinel.released) release(sentinel);
      sentinel = null;
    };
  }, [active]);
}
