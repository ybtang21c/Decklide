import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Pause,
  Play,
  RotateCcw,
  StickyNote,
  X,
} from 'lucide-react';
import { parseDeck } from '../deck/parser';
import {
  getAspectRatioDimensions,
  type Deck,
  type Slide,
} from '../deck/types';
import type { DeckTheme } from '../themes/schema';
import { renderMarkdown } from '../markdown/render';
import { typesetMath } from '../deck/mathjax';
import { SlideCanvas } from './SlideCanvas';
import { SlideFrame } from './SlideFrame';
import { PresenterSlideNavigator } from './PresenterSlideNavigator';
import {
  createSnapshotAssetResolver,
  createSnapshotMediaFailureResolver,
  createSnapshotMediaInfoResolver,
  PRESENTATION_STATE_KEY,
  readPresentationSnapshot,
  writePresentationCommand,
} from '../presentation/session';
import type { PresentationSnapshot } from '../presentation/session';
import { useRemoteResourceLibrary } from '../remote/library';
import { useScreenWakeLock } from '../presentation/wakeLock';
import { isRemoteMediaSource, normalizeRemoteMediaUrl } from '../remote/url';

function formatElapsed(seconds: number): string {
  const total = Math.max(0, Math.floor(seconds));
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const secs = total % 60;
  if (hours > 0) {
    return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${String(minutes).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

/**
 * Keep a reference stable when a JSON snapshot is reread with the same value.
 * Presenter snapshots are serialized through localStorage for every page/
 * source update, so fresh theme/asset objects would otherwise invalidate all
 * prepared slide scenes even when their content did not change.
 */
function useStableSnapshotValue<T>(value: T | undefined): T | undefined {
  const lastSourceRef = useRef<T | undefined>(value);
  const cacheRef = useRef<{ key: string; value: T | undefined }>({
    key: value === undefined ? '\u0000' : JSON.stringify(value),
    value,
  });
  if (lastSourceRef.current !== value) {
    const key = value === undefined ? '\u0000' : JSON.stringify(value);
    if (cacheRef.current.key !== key) {
      cacheRef.current = { key, value };
    }
    lastSourceRef.current = value;
  }
  return cacheRef.current.value;
}

function NotesPane({
  notes,
  resolveAsset,
  resolveMediaInfo,
  resolveMediaFailure,
  remoteImagesAllowed,
}: {
  notes: string;
  resolveAsset: (src: string) => string | undefined;
  resolveMediaInfo?: (src: string) => { width: number; height: number } | undefined;
  resolveMediaFailure: (src: string) => { code: string; message: string } | undefined;
  remoteImagesAllowed: boolean;
}) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const result = useMemo(
    () =>
      notes.trim()
        ? renderMarkdown(notes, {
            resolveAsset,
            resolveMediaInfo,
            resolveMediaFailure,
            remoteImagesAllowed,
          })
        : null,
    [notes, resolveAsset, resolveMediaInfo, resolveMediaFailure, remoteImagesAllowed],
  );

  useEffect(() => {
    if (!hostRef.current || !result) return;
    void typesetMath(hostRef.current);
  }, [result]);

  if (!result) {
    return (
      <div className="presenter-notes-empty">
        本页没有演讲者备注。
      </div>
    );
  }

  return (
    <div
      ref={hostRef}
      className="presenter-notes-markdown ds-markdown"
      dangerouslySetInnerHTML={{ __html: result.html }}
    />
  );
}

export function PresenterApp() {
  const [snapshot, setSnapshot] = useState<PresentationSnapshot | null>(() =>
    readPresentationSnapshot(),
  );
  const remoteLibrary = useRemoteResourceLibrary();
  const [elapsed, setElapsed] = useState(0);
  const [timerRunning, setTimerRunning] = useState(true);
  const [allSlidesOpen, setAllSlidesOpen] = useState(false);

  useScreenWakeLock(Boolean(snapshot?.active));

  useEffect(() => {
    document.documentElement.classList.add('presenter-mode');
    document.title = 'Decklide 演讲者视图';
    return () => {
      document.documentElement.classList.remove('presenter-mode');
      document.title = 'Decklide — 只读幻灯片查看器';
    };
  }, []);

  useEffect(() => {
    const refresh = (): void => {
      setSnapshot(readPresentationSnapshot());
    };
    const onStorage = (event: StorageEvent): void => {
      if (event.key === PRESENTATION_STATE_KEY) refresh();
    };
    window.addEventListener('storage', onStorage);
    window.addEventListener('focus', refresh);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      window.removeEventListener('storage', onStorage);
      window.removeEventListener('focus', refresh);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, []);

  useEffect(() => {
    if (!snapshot || snapshot.active) return;
    // The window is normally opened by the audience window script, so the
    // browser permits this self-close. If it is blocked, the ended state below
    // remains visible with an explicit close button instead.
    window.close();
  }, [snapshot?.active]);

  useEffect(() => {
    if (!snapshot?.active) setAllSlidesOpen(false);
  }, [snapshot?.active]);

  useEffect(() => {
    setElapsed(0);
    setTimerRunning(true);
  }, [snapshot?.startedAt]);

  useEffect(() => {
    if (!snapshot?.active || !timerRunning) return;
    const timer = window.setInterval(() => {
      setElapsed((value) => value + 1);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [snapshot?.active, timerRunning]);

  const deck: Deck | null = useMemo(
    () => (snapshot ? parseDeck(snapshot.source) : null),
    [snapshot?.source],
  );
  const visibleSlides = useMemo(
    () => (deck ? deck.slides.filter((slide) => !slide.hidden) : []),
    [deck],
  );
  const stableAssets = useStableSnapshotValue(snapshot?.assets);
  const stableAssetMedia = useStableSnapshotValue(snapshot?.assetMedia);
  const stableAssetFailures = useStableSnapshotValue(snapshot?.assetFailures);
  const stableTheme = useStableSnapshotValue(snapshot?.theme);

  const resolveAsset = useMemo(() => {
    const snapshotResolver = snapshot
      ? createSnapshotAssetResolver(stableAssets ?? {}, snapshot.assetBaseDir)
      : () => undefined;
    return (src: string): string | undefined => {
      if (isRemoteMediaSource(src)) {
        const url = normalizeRemoteMediaUrl(src);
        return url ? remoteLibrary.byUrl.get(url)?.blobUrl : undefined;
      }
      return snapshotResolver(src);
    };
  }, [stableAssets, snapshot?.assetBaseDir, remoteLibrary.byUrl]);
  const resolveMediaInfo = useMemo(() => {
    const snapshotResolver = createSnapshotMediaInfoResolver(
      stableAssetMedia,
      snapshot?.assetBaseDir,
    );
    return (src: string) => {
      if (isRemoteMediaSource(src)) {
        const url = normalizeRemoteMediaUrl(src);
        return url ? remoteLibrary.byUrl.get(url)?.mediaInfo : undefined;
      }
      return snapshotResolver(src);
    };
  }, [stableAssetMedia, snapshot?.assetBaseDir, remoteLibrary.byUrl]);
  const resolveMediaFailure = useMemo(
    () =>
      createSnapshotMediaFailureResolver(
        stableAssetFailures,
        snapshot?.assetBaseDir,
      ),
    [stableAssetFailures, snapshot?.assetBaseDir],
  );
  // Keep this identity stable across timer ticks: SlideCanvas keys its prepared
  // scene by these inputs, and a fresh object here would remount and re-render
  // the presenter's current/next slides every second.
  const renderEnv = useMemo(
    () => ({
      resolveAsset,
      resolveMediaInfo,
      resolveMediaFailure,
      remoteImagesAllowed: snapshot?.allowRemoteImages ?? false,
      allowDeepAutoscale: snapshot?.allowDeepAutoscale ?? false,
    }),
    [
      resolveAsset,
      resolveMediaInfo,
      resolveMediaFailure,
      snapshot?.allowRemoteImages,
      snapshot?.allowDeepAutoscale,
    ],
  );

  const navigateAnchor = (targetSlideIndex: number): void => {
    const targetVisible = visibleSlides.findIndex(
      (slide) => slide.index === targetSlideIndex,
    );
    if (targetVisible >= 0) writePresentationCommand('goto', targetVisible);
  };

  const theme: DeckTheme | null = stableTheme ?? null;

  useEffect(() => {
    if (!snapshot?.active) return;
    const handler = (event: KeyboardEvent): void => {
      if (allSlidesOpen || event.defaultPrevented) return;
      if (event.metaKey || event.ctrlKey || event.altKey) return;

      // Playback-level controls work regardless of which presenter control has
      // focus. The all-slides dialog is handled by its own modal before this
      // window-level listener runs.
      if (event.key === 'Escape') {
        event.preventDefault();
        if (!event.repeat) writePresentationCommand('end');
        return;
      }
      if (event.key.toLowerCase() === 'x') {
        event.preventDefault();
        if (!event.repeat) writePresentationCommand('swap-screens');
        return;
      }

      const target = event.target as HTMLElement | null;
      if (
        target?.tagName === 'INPUT' ||
        target?.tagName === 'TEXTAREA' ||
        target?.tagName === 'VIDEO' ||
        target?.tagName === 'AUDIO' ||
        target?.closest('a') ||
        target?.isContentEditable
      ) {
        return;
      }
      // Space is a normal "next" key in the audience view, but when focus is on
      // a button/thumbnail it must activate that control rather than both
      // advancing the deck and firing the control. Arrow/Page keys remain
      // available for advancing even while a button has focus.
      if (event.key === ' ' && target?.closest('button, [role="button"]')) return;
      if (
        event.key === 'ArrowRight' ||
        event.key === 'ArrowDown' ||
        event.key === 'PageDown'
      ) {
        event.preventDefault();
        writePresentationCommand('next');
      } else if (
        event.key === 'ArrowLeft' ||
        event.key === 'ArrowUp' ||
        event.key === 'PageUp'
      ) {
        event.preventDefault();
        writePresentationCommand('prev');
      } else if (event.key === 'Home') {
        event.preventDefault();
        writePresentationCommand('goto', 0);
      } else if (event.key === 'End') {
        event.preventDefault();
        writePresentationCommand('goto', Math.max(0, visibleSlides.length - 1));
      } else if (event.key === ' ') {
        event.preventDefault();
        // A normal space advances; Shift+Space steps back.
        writePresentationCommand(event.shiftKey ? 'prev' : 'next');
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [allSlidesOpen, snapshot?.active, visibleSlides.length]);

  if (!snapshot || !deck || !theme) {
    return (
      <div className="presenter-shell presenter-shell--center">
        <div className="presenter-waiting">
          <div className="presenter-waiting-mark">DECKLIDE</div>
          <h1>等待演示开始</h1>
          <p>
            请从 Decklide 的放映窗口点击“演讲者视图”。
            <br />
            演示开始后，此窗口会显示当前页、下一页和备注。
          </p>
          <button
            type="button"
            className="btn btn--soft presenter-waiting-button"
            onClick={() => window.close()}
          >
            关闭此窗口
          </button>
        </div>
      </div>
    );
  }

  if (!snapshot.active) {
    return (
      <div className="presenter-shell presenter-shell--center">
        <div className="presenter-waiting">
          <div className="presenter-waiting-mark">DECKLIDE</div>
          <h1>演示已结束</h1>
          <p>你可以关闭此窗口，回到 Decklide 的阅读视图。</p>
          <button
            type="button"
            className="btn btn--soft presenter-waiting-button"
            onClick={() => window.close()}
          >
            关闭此窗口
          </button>
        </div>
      </div>
    );
  }

  const rawIndex = snapshot.visibleIndex;
  const index = Math.max(0, Math.min(visibleSlides.length - 1, rawIndex));
  const current: Slide | undefined = visibleSlides[index];
  const next: Slide | undefined = visibleSlides[index + 1];

  if (!current) {
    return (
      <div className="presenter-shell presenter-shell--center">
        <div className="presenter-waiting">
          <h1>没有可放映的幻灯片</h1>
          <p>演示文稿中的页面都已被标记为隐藏。</p>
        </div>
      </div>
    );
  }

  const dimensions = getAspectRatioDimensions(deck.settings.aspectRatio);
  const buildStep = Math.max(0, Math.min(snapshot.buildStep ?? 0, snapshot.buildTotal ?? 0));
  const buildTotal = snapshot.buildTotal ?? 0;
  const canPrev = index > 0 || buildStep > 0;
  const canNext = index < visibleSlides.length - 1 || buildStep < buildTotal;
  const selectVisibleSlide = (targetVisibleIndex: number): void => {
    // Re-selecting the current page must not send a goto command: goto resets
    // the build step on the audience side. The explicit "all slides" close
    // path still dismisses its dialog for the current page.
    if (targetVisibleIndex === index) return;
    writePresentationCommand('goto', targetVisibleIndex);
  };
  return (
    <div className="presenter-shell">
      <header className="presenter-topbar">
        <div className="presenter-brand">
          <span className="presenter-brand-mark" aria-hidden="true">
            D
          </span>
          <span className="presenter-brand-name">Decklide</span>
          <span className="presenter-brand-sub">演讲者视图</span>
        </div>
        <div className="presenter-file">
          {snapshot.fileName}
          <span className="presenter-topbar-dot" aria-hidden="true" />
          <span>第 {index + 1} / {visibleSlides.length} 页</span>
          {buildTotal > 0 ? <span>构建 {buildStep} / {buildTotal}</span> : null}
        </div>
        <div className="presenter-timer" aria-live="off">
          <span className="presenter-timer-label">计时</span>
          <span className="presenter-timer-value">{formatElapsed(elapsed)}</span>
          <button
            type="button"
            className="presenter-timer-button"
            onClick={() => setTimerRunning((running) => !running)}
            title={timerRunning ? '暂停计时' : '继续计时'}
            aria-label={timerRunning ? '暂停计时' : '继续计时'}
          >
            {timerRunning ? <Pause size={15} /> : <Play size={15} />}
          </button>
          <button
            type="button"
            className="presenter-timer-button"
            onClick={() => setElapsed(0)}
            title="重置计时"
            aria-label="重置计时"
          >
            <RotateCcw size={14} />
          </button>
        </div>
      </header>

      <main className="presenter-main">
        <section className="presenter-current" aria-label="当前幻灯片">
          <div className="presenter-section-label">
            <span>当前</span>
            <span className="presenter-section-title">
              {current.title || `第 ${index + 1} 页`}
            </span>
          </div>
          <div className="presenter-current-stage">
            <SlideFrame
              baseWidth={dimensions.width}
              baseHeight={dimensions.height}
              fit="contain"
            >
              <SlideCanvas
                deck={deck}
                slide={current}
                theme={theme}
                baseWidth={dimensions.width}
                baseHeight={dimensions.height}
                renderEnv={renderEnv}
                buildStep={buildStep}
                onNavigateAnchor={navigateAnchor}
              />
            </SlideFrame>
          </div>
        </section>

        <aside className="presenter-side">
          <section className="presenter-next" aria-label="下一页">
            <div className="presenter-section-label">
              <span>下一页</span>
              <span className="presenter-section-title">
                {next ? next.title || `第 ${index + 2} 页` : '最后一页'}
              </span>
            </div>
            <div className="presenter-next-stage">
              {next ? (
                <SlideFrame
                  baseWidth={dimensions.width}
                  baseHeight={dimensions.height}
                  fit="width"
                >
                  <SlideCanvas
                    deck={deck}
                    slide={next}
                    theme={theme}
                    baseWidth={dimensions.width}
                    baseHeight={dimensions.height}
                    renderEnv={renderEnv}
                  />
                </SlideFrame>
              ) : (
                <div className="presenter-end-card">没有下一页</div>
              )}
            </div>
          </section>

          <section className="presenter-notes" aria-label="演讲者备注">
            <div className="presenter-section-label">
              <span>
                <StickyNote size={14} />
                演讲者备注
              </span>
            </div>
            <div className="presenter-notes-scroll">
              <NotesPane
                notes={current.notes}
                resolveAsset={resolveAsset}
                resolveMediaInfo={resolveMediaInfo}
                resolveMediaFailure={resolveMediaFailure}
                remoteImagesAllowed={snapshot.allowRemoteImages}
              />
            </div>
          </section>
        </aside>
      </main>

      <PresenterSlideNavigator
        deck={deck}
        visibleSlides={visibleSlides}
        currentIndex={index}
        theme={theme}
        baseWidth={dimensions.width}
        baseHeight={dimensions.height}
        renderEnv={renderEnv}
        allSlidesOpen={allSlidesOpen}
        onAllSlidesOpenChange={setAllSlidesOpen}
        onSelectSlide={selectVisibleSlide}
      />

      <footer className="presenter-controls" aria-label="演讲者控制">
        <button
          type="button"
          className="presenter-control-button"
          onClick={() => writePresentationCommand('prev')}
          disabled={!canPrev}
        >
          <ChevronLeft size={20} />
          <span>上一张</span>
        </button>
        <button
          type="button"
          className="presenter-control-button presenter-control-button--primary"
          onClick={() => writePresentationCommand('next')}
          disabled={!canNext}
        >
          <span>下一张</span>
          <ChevronRight size={20} />
        </button>
        <span className="presenter-control-hint">
          ← → 翻页 · 空格下一页
        </span>
        <button
          type="button"
          className="presenter-control-button presenter-control-button--danger"
          onClick={() => writePresentationCommand('end')}
        >
          <X size={17} />
          <span>结束演示</span>
        </button>
      </footer>
    </div>
  );
}
