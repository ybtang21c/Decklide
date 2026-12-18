import { describe, expect, it } from 'vitest';
import { shouldConnectDesktopEvents } from './desktopLifecycle';

describe('desktop launcher lifecycle', () => {
  it('connects from every installed-mode window, including the presenter window', () => {
    expect(shouldConnectDesktopEvents('?desktop=1')).toBe(true);
    expect(shouldConnectDesktopEvents('?presenter=1&desktop=1')).toBe(true);
    expect(shouldConnectDesktopEvents('?presenter=1')).toBe(false);
    expect(shouldConnectDesktopEvents('?desktop=0')).toBe(false);
    expect(shouldConnectDesktopEvents('')).toBe(false);
  });
});
