import { describe, expect, it } from 'vitest';
import { buildPresenterUrlFrom } from './presenterUrl';

describe('presenter window URL', () => {
  it('keeps only the installed-desktop marker in addition to presenter mode', () => {
    expect(
      buildPresenterUrlFrom('http://127.0.0.1:47831/?view=deck&desktop=1#slide-3'),
    ).toBe('http://127.0.0.1:47831/?presenter=1&desktop=1');
    expect(buildPresenterUrlFrom('http://127.0.0.1:47831/?view=deck')).toBe(
      'http://127.0.0.1:47831/?presenter=1',
    );
  });
});
