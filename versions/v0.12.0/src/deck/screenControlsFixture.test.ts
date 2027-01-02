import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { parseDeck } from './parser';

describe('screen-controls fixture (FIX-21)', () => {
  it('has seven visible pages, one hidden page, builds and notes', () => {
    const source = readFileSync(
      path.resolve(process.cwd(), 'tests/fixtures/screen-controls/demo.md'),
      'utf8',
    );
    const deck = parseDeck(source);
    const visible = deck.slides.filter((slide) => !slide.hidden);

    expect(deck.slides).toHaveLength(8);
    expect(visible).toHaveLength(7);
    expect(deck.slides.filter((slide) => slide.hidden)).toHaveLength(1);
    expect(visible[0].title).toBe('演示屏幕控制测试');
    expect(visible[2].title).toBe('第三页：构建连续');
    expect(visible[2].settings.builds).toBe('all');
    expect(visible[0].notes).toContain('开场备注');
  });
});
