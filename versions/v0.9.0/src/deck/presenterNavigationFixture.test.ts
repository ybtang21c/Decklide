import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { parseDeck } from './parser';

function fixtureSource(name: string): string {
  return readFileSync(
    path.resolve(process.cwd(), 'tests/fixtures', name, 'demo.md'),
    'utf8',
  );
}

describe('presenter navigation fixtures (FIX-20)', () => {
  it('has 61 visible pages plus one hidden comment page, with builds/media', () => {
    const deck = parseDeck(fixtureSource('presenter-navigation'));
    const visible = deck.slides.filter((slide) => !slide.hidden);

    expect(deck.slides).toHaveLength(62);
    expect(visible).toHaveLength(61);
    expect(deck.slides.filter((slide) => slide.hidden)).toHaveLength(1);
    expect(deck.slides[0].title).toBe('演讲者导航测试');
    expect(visible.some((slide) => slide.title === '构建页：从第一步开始')).toBe(true);
    expect(visible.some((slide) => slide.body.includes('nav-image.svg'))).toBe(true);
    expect(visible.some((slide) => slide.body.includes('pdf-sample.pdf'))).toBe(true);
    expect(visible.some((slide) => slide.body.includes('$E = mc^2$'))).toBe(true);
  });

  it('has 105 visible text pages for long-deck navigation checks', () => {
    const deck = parseDeck(fixtureSource('presenter-navigation-large'));
    expect(deck.slides).toHaveLength(105);
    expect(deck.slides.filter((slide) => !slide.hidden)).toHaveLength(105);
    expect(deck.slides[104].title).toBe('长演示第 105 页');
  });
});
