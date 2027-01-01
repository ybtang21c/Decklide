import type { PickedFileHandle } from './fsAccess';

export interface SourceWatcherCallbacks {
  onUpdate: (payload: { text: string; lastModified: number; size: number }) => void;
  onError: (error: unknown) => void;
  onRecovered?: () => void;
}

export interface SourceWatcherOptions {
  intervalMs?: number;
  initial?: { text: string; lastModified: number; size: number };
}

export interface SourceWatcher {
  checkNow: () => Promise<void>;
  stop: () => void;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => window.setTimeout(resolve, ms));
}

/**
 * Poll a read-only Markdown file handle. A stable-file check avoids treating a
 * half-written save as the next version; if reading or permission fails, the
 * caller keeps its last valid deck and can report the problem.
 */
export function watchMarkdownFile(
  handle: PickedFileHandle,
  callbacks: SourceWatcherCallbacks,
  options: SourceWatcherOptions = {},
): SourceWatcher {
  const intervalMs = options.intervalMs ?? 300;
  let lastText = options.initial?.text ?? '';
  let lastModified = options.initial?.lastModified ?? -1;
  let lastSize = options.initial?.size ?? -1;
  let stopped = false;
  let checking = false;
  let hadReadError = false;
  let timer = 0;

  const readIfStable = async (): Promise<{ text: string; file: File } | null> => {
    const first = await handle.getFile();
    if (first.lastModified === lastModified && first.size === lastSize) {
      return null;
    }
    await sleep(80);
    const second = await handle.getFile();
    if (
      second.lastModified !== first.lastModified ||
      second.size !== first.size
    ) {
      return null;
    }
    return { file: second, text: await second.text() };
  };

  const check = async (): Promise<void> => {
    if (stopped || checking) return;
    checking = true;
    try {
      if (lastModified < 0) {
        const file = await handle.getFile();
        lastModified = file.lastModified;
        lastSize = file.size;
        lastText = await file.text();
        return;
      }
      const stable = await readIfStable();
      if (!stable) {
        if (hadReadError) {
          hadReadError = false;
          callbacks.onRecovered?.();
        }
        return;
      }
      lastModified = stable.file.lastModified;
      lastSize = stable.file.size;
      if (stable.text === lastText) {
        hadReadError = false;
        callbacks.onRecovered?.();
        return;
      }
      lastText = stable.text;
      callbacks.onUpdate({
        text: stable.text,
        lastModified: lastModified,
        size: lastSize,
      });
      hadReadError = false;
      callbacks.onRecovered?.();
    } catch (error) {
      hadReadError = true;
      callbacks.onError(error);
    } finally {
      checking = false;
    }
  };

  const schedule = (): void => {
    if (stopped) return;
    timer = window.setInterval(() => {
      void check();
    }, intervalMs);
  };

  const onVisibility = (): void => {
    if (!document.hidden) void check();
  };
  const onFocus = (): void => {
    void check();
  };

  schedule();
  document.addEventListener('visibilitychange', onVisibility);
  window.addEventListener('focus', onFocus);

  return {
    checkNow: check,
    stop: () => {
      stopped = true;
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('focus', onFocus);
    },
  };
}
