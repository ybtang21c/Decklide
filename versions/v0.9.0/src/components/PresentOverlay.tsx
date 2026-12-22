import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Maximize2,
  Minimize2,
  MonitorUp,
  Pause,
  Square,
  X,
} from 'lucide-react';
import type { Deck, Slide } from '../deck/types';
import type { DeckTheme } from '../themes/schema';
import type { RenderEnv } from '../markdown/env';
import { SlideFrame } from './SlideFrame';
import { SlideCanvas } from './SlideCanvas';

interface PresentOverlayProps {
  deck: Deck;
  slide: Slide;
  theme: DeckTheme;
  buildStep: number;
  buildTotal: number;
  visibleIndex: number;
  visibleCount: number;
  baseWidth: number;
  baseHeight: number;
  renderEnv: RenderEnv;
  canPrev: boolean;
  canNext: boolean;
  onPrev: () => void;
  onNext: () => void;
  onFirst: () => void;
  onLast: () => void;
  onExit: () => void;
  onOpenPresenter: () => void;
  onSwapScreens: () => void;
  onFullscreenExitIntent: () => void;
  onNavigateAnchor?: (slideIndex: number) => void;
}

export function PresentOverlay({
  deck,
  slide,
  theme,
  buildStep,
  buildTotal,
  visibleIndex,
  visibleCount,
  baseWidth,
  baseHeight,
  renderEnv,
  canPrev,
  canNext,
  onPrev,
  onNext,
  onFirst,
  onLast,
  onExit,
  onOpenPresenter,
  onSwapScreens,
  onFullscreenExitIntent,
  onNavigateAnchor,
}: PresentOverlayProps) {
  const overlayRef = useRef<HTMLDivElement | null>(null);
  const hideUiTimerRef = useRef<number | null>(null);
  const [screenMode, setScreenMode] = useState<'normal' | 'black' | 'pause'>('normal');
  const [uiVisible, setUiVisible] = useState(true);
  const [isFullscreen, setIsFullscreen] = useState(
    typeof document !== 'undefined' && Boolean(document.fullscreenElement),
  );

  useEffect(() => {
    overlayRef.current?.focus();
  }, []);

  useEffect(() => {
    const handler = (): void => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', handler);
    return () => document.removeEventListener('fullscreenchange', handler);
  }, []);

  const toggleFullscreen = (): void => {
    if (document.fullscreenElement) {
      // F/the full-screen button must only toggle fullscreen; it must not be
      // mistaken for the browser-initiated Escape exit that ends the show.
      onFullscreenExitIntent();
      void document.exitFullscreen().catch(() => undefined);
    } else {
      void overlayRef.current?.requestFullscreen().catch(() => undefined);
    }
  };

  const revealUi = useCallback((): void => {
    setUiVisible(true);
    if (hideUiTimerRef.current !== null) window.clearTimeout(hideUiTimerRef.current);
    hideUiTimerRef.current = window.setTimeout(() => {
      hideUiTimerRef.current = null;
      setUiVisible(false);
    }, 2600);
  }, []);

  useEffect(() => {
    revealUi();
    return () => {
      if (hideUiTimerRef.current !== null) window.clearTimeout(hideUiTimerRef.current);
    };
  }, [revealUi]);

  useEffect(() => {
    revealUi();
  }, [revealUi, screenMode]);


  useEffect(() => {
    const handler = (event: KeyboardEvent): void => {
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      if (event.defaultPrevented) return;
      const target = event.target as HTMLElement | null;
      const lower = event.key.toLowerCase();

      // Escape always ends presentation, including when a link/media element
      // has focus. In native fullscreen the browser may consume Escape before
      // this handler; App also watches fullscreenchange for that path.
      if (event.key === 'Escape') {
        event.preventDefault();
        onExit();
        return;
      }
      const textEntry =
        target?.tagName === 'INPUT' ||
        target?.tagName === 'TEXTAREA' ||
        target?.tagName === 'SELECT' ||
        target?.isContentEditable;
      if (lower === 'x' && !textEntry) {
        event.preventDefault();
        if (!event.repeat) onSwapScreens();
        return;
      }

      const interactive =
        target?.tagName === 'INPUT' ||
        target?.tagName === 'TEXTAREA' ||
        target?.tagName === 'VIDEO' ||
        target?.tagName === 'AUDIO' ||
        target?.tagName === 'A' ||
        target?.isContentEditable;
      if (interactive) return;

      revealUi();
      if (lower === 'b' || lower === 'w') {
        if (!event.repeat) {
          event.preventDefault();
          setScreenMode((current) => {
            if (lower === 'b') return current === 'black' ? 'normal' : 'black';
            return current === 'pause' ? 'normal' : 'pause';
          });
        }
        return;
      }

      if (screenMode !== 'normal') {
        if (lower === 'f') {
          toggleFullscreen();
        } else if (lower === 'p') {
          onOpenPresenter();
        }
        return;
      }

      switch (event.key) {
        case 'ArrowRight':
        case 'ArrowDown':
        case 'PageDown':
          event.preventDefault();
          onNext();
          break;
        case 'ArrowLeft':
        case 'ArrowUp':
        case 'PageUp':
          event.preventDefault();
          onPrev();
          break;
        case 'Home':
          event.preventDefault();
          onFirst();
          break;
        case 'End':
          event.preventDefault();
          onLast();
          break;
        case ' ':
          event.preventDefault();
          if (event.shiftKey) onPrev();
          else onNext();
          break;
        case 'f':
        case 'F':
          toggleFullscreen();
          break;
        case 'p':
        case 'P':
          onOpenPresenter();
          break;
        default:
          break;
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [
    onFirst,
    onExit,
    onLast,
    onNext,
    onOpenPresenter,
    onPrev,
    onSwapScreens,
    onFullscreenExitIntent,
    revealUi,
    screenMode,
  ]);

  return (
    <div
      ref={overlayRef}
      className={`present-overlay${uiVisible ? '' : ' present-overlay--ui-hidden'}`}
      tabIndex={-1}
      onMouseMove={revealUi}
      role="dialog"
      aria-modal="true"
      aria-label="幻灯片放映"
    >
      <div className="present-topline">
        <span className="present-kicker">DECKLIDE · 放映</span>
        <span className="present-counter">
          {visibleIndex + 1} / {visibleCount}
          {buildTotal > 0 ? ` · 构建 ${Math.min(buildStep, buildTotal)} / ${buildTotal}` : ''}
        </span>
      </div>

      <div className="present-viewport">
        <div className="present-frame-host">
          <SlideFrame
            baseWidth={baseWidth}
            baseHeight={baseHeight}
            fit="contain"
          >
            <SlideCanvas
              deck={deck}
              slide={slide}
              theme={theme}
              baseWidth={baseWidth}
              baseHeight={baseHeight}
              renderEnv={renderEnv}
              buildStep={buildStep}
              onNavigateAnchor={onNavigateAnchor}
            />
          </SlideFrame>
        </div>
      </div>

      {screenMode === 'black' ? (
        <div className="present-blank present-blank--black" aria-hidden="true" />
      ) : null}
      {screenMode === 'pause' ? (
        <div className="present-blank present-blank--pause" role="status" aria-live="polite">
          <span className="present-blank-kicker">PAUSED</span>
          <strong>已暂停</strong>
          <span className="present-blank-hint">按 W 继续</span>
        </div>
      ) : null}

      <div className="present-controls" role="toolbar" aria-label="放映控制">
        <button
          type="button"
          className="present-control"
          onClick={onPrev}
          disabled={!canPrev || screenMode !== 'normal'}
          title="上一张（←）"
          aria-label="上一张"
        >
          <ChevronLeft size={20} />
        </button>
        <span className="present-page-indicator">
          {visibleIndex + 1}
          <span>/</span>
          {visibleCount}
        </span>
        <button
          type="button"
          className="present-control"
          onClick={onNext}
          disabled={!canNext || screenMode !== 'normal'}
          title="下一张（→ / 空格）"
          aria-label="下一张"
        >
          <ChevronRight size={20} />
        </button>
        <span className="present-control-separator" />
        <button
          type="button"
          className={`present-control${screenMode === 'black' ? ' is-active' : ''}`}
          onClick={() => {
            setScreenMode((current) => (current === 'black' ? 'normal' : 'black'));
            revealUi();
          }}
          title="黑屏（B）"
          aria-label="黑屏"
          aria-pressed={screenMode === 'black'}
        >
          <Square size={15} />
        </button>
        <button
          type="button"
          className={`present-control${screenMode === 'pause' ? ' is-active' : ''}`}
          onClick={() => {
            setScreenMode((current) => (current === 'pause' ? 'normal' : 'pause'));
            revealUi();
          }}
          title="暂停页（W）"
          aria-label="暂停页"
          aria-pressed={screenMode === 'pause'}
        >
          <Pause size={17} />
        </button>
        <button
          type="button"
          className="present-control present-control--wide"
          onClick={onOpenPresenter}
          title="演讲者视图（P）"
        >
          <MonitorUp size={17} />
          <span>演讲者视图</span>
        </button>
        <button
          type="button"
          className="present-control"
          onClick={toggleFullscreen}
          title={isFullscreen ? '退出全屏（F）' : '全屏（F）'}
          aria-label={isFullscreen ? '退出全屏' : '全屏'}
        >
          {isFullscreen ? <Minimize2 size={18} /> : <Maximize2 size={18} />}
        </button>
        <button
          type="button"
          className="present-control"
          onClick={onExit}
          title="结束放映（Esc）"
          aria-label="结束放映"
        >
          <X size={20} />
        </button>
      </div>
    </div>
  );
}
