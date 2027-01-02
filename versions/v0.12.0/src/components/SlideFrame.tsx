import { useLayoutEffect, useRef, useState } from 'react';
import type { CSSProperties, ReactNode } from 'react';

interface SlideFrameProps {
  baseWidth: number;
  baseHeight: number;
  fit?: 'width' | 'contain';
  className?: string;
  style?: CSSProperties;
  children: ReactNode;
}

export function SlideFrame({
  baseWidth,
  baseHeight,
  fit = 'width',
  className,
  style,
  children,
}: SlideFrameProps) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const [box, setBox] = useState({ width: 0, height: 0 });

  useLayoutEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    const update = (): void => {
      const rect = host.getBoundingClientRect();
      const nextWidth = rect.width;
      const nextHeight = fit === 'contain' ? rect.height : 0;
      setBox((previous) => {
        if (
          Math.abs(previous.width - nextWidth) < 0.4 &&
          Math.abs(previous.height - nextHeight) < 0.4
        ) {
          return previous;
        }
        return { width: nextWidth, height: nextHeight };
      });
    };
    update();
    const observer = new ResizeObserver(update);
    observer.observe(host);
    return () => observer.disconnect();
  }, [fit, baseWidth, baseHeight]);

  const rawScale =
    fit === 'contain'
      ? Math.min(box.width / baseWidth, box.height / baseHeight)
      : box.width / baseWidth;
  const scale = Number.isFinite(rawScale) && rawScale > 0 ? rawScale : 0;
  const worldWidth = baseWidth * scale;
  const worldHeight = baseHeight * scale;

  return (
    <div
      ref={hostRef}
      className={`ds-frame ds-frame--${fit}${className ? ` ${className}` : ''}`}
      style={
        fit === 'width'
          ? { aspectRatio: `${baseWidth} / ${baseHeight}`, ...style }
          : style
      }
    >
      <div
        className="ds-frame__world"
        style={{ width: worldWidth, height: worldHeight }}
      >
        <div
          className="ds-frame__stage"
          style={{
            width: baseWidth,
            height: baseHeight,
            transform: `scale(${scale})`,
          }}
        >
          {children}
        </div>
      </div>
    </div>
  );
}
