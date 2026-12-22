import { describe, expect, it, vi } from 'vitest';
import {
  discoverPresentationScreens,
  planPresentationScreens,
  presenterWindowBounds,
  presenterWindowFeatures,
  supportsWindowManagement,
  swapPresentationScreenPlan,
} from './display';
import type { PresentationScreen } from './display';

function screen(overrides: Partial<PresentationScreen> = {}): PresentationScreen {
  return {
    label: 'Screen',
    left: 0,
    top: 0,
    width: 1440,
    height: 900,
    availLeft: 0,
    availTop: 0,
    availWidth: 1440,
    availHeight: 900,
    isPrimary: false,
    isInternal: false,
    ...overrides,
  };
}

function fakeWindow(
  isExtended: boolean | undefined,
  getScreenDetails?: () => Promise<unknown>,
): Window {
  return {
    screen: { isExtended },
    ...(getScreenDetails ? { getScreenDetails } : {}),
  } as unknown as Window;
}

describe('planPresentationScreens', () => {
  it('puts the presenter on the OS primary screen and moves slides off it when the current screen is primary', () => {
    const primary = screen({ label: 'Primary', isPrimary: true, isInternal: true });
    const secondary = screen({ label: 'Secondary', left: 1440 });
    const plan = planPresentationScreens([primary, secondary], primary);
    expect(plan).not.toBeNull();
    expect(plan?.presenter).toBe(primary);
    expect(plan?.audience).toBe(secondary);
  });

  it('keeps slides on the current non-primary screen and puts the presenter on the primary screen', () => {
    const primary = screen({ label: 'Primary', isPrimary: true, isInternal: true });
    const secondary = screen({ label: 'Secondary', left: 1440 });
    const plan = planPresentationScreens([primary, secondary], secondary);
    expect(plan).not.toBeNull();
    expect(plan?.presenter).toBe(primary);
    expect(plan?.audience).toBe(secondary);
  });

  it('honors the OS primary screen over internal or current-screen priority', () => {
    const primaryExternal = screen({ label: 'Primary external', isPrimary: true });
    const internalSecondary = screen({
      label: 'Built-in',
      left: 1440,
      isInternal: true,
    });
    const plan = planPresentationScreens(
      [primaryExternal, internalSecondary],
      internalSecondary,
    );
    expect(plan).not.toBeNull();
    expect(plan?.presenter).toBe(primaryExternal);
    expect(plan?.audience).toBe(internalSecondary);
  });

  it('chooses the first non-primary screen for slides when the audience starts on the primary screen', () => {
    const primary = screen({ label: 'Primary', isPrimary: true });
    const second = screen({ label: 'Second', left: 1440 });
    const third = screen({ label: 'Third', left: 2880 });
    const plan = planPresentationScreens([primary, second, third], primary);
    expect(plan?.presenter).toBe(primary);
    expect(plan?.audience).toBe(second);
  });

  it('uses the current non-primary screen and leaves the other non-primary screens untouched', () => {
    const primary = screen({ label: 'Primary', isPrimary: true });
    const second = screen({ label: 'Second', left: 1440 });
    const third = screen({ label: 'Third', left: 2880 });
    const plan = planPresentationScreens([primary, second, third], third);
    expect(plan?.presenter).toBe(primary);
    expect(plan?.audience).toBe(third);
  });

  it('falls back to the current screen for the presenter role when the API omits isPrimary', () => {
    const current = screen({ label: 'Current', isInternal: true });
    const other = screen({ label: 'Other', left: 1440 });
    const plan = planPresentationScreens([current, other], current);
    expect(plan?.presenter).toBe(current);
    expect(plan?.audience).toBe(other);
  });

  it('returns null for a single-screen setup', () => {
    const only = screen({ isPrimary: true, isInternal: true });
    expect(planPresentationScreens([only], only)).toBeNull();
  });

  it('swaps only the selected presenter and audience screens', () => {
    const primary = screen({ label: 'Primary', isPrimary: true });
    const secondary = screen({ label: 'Secondary', left: 1440 });
    const swapped = swapPresentationScreenPlan({ presenter: primary, audience: secondary });
    expect(swapped.presenter).toBe(secondary);
    expect(swapped.audience).toBe(primary);
  });
});

describe('discoverPresentationScreens', () => {
  it('does not request detailed screens when the desktop is not extended', async () => {
    const getScreenDetails = vi.fn(async () => ({ screens: [], currentScreen: screen() }));
    const result = await discoverPresentationScreens(fakeWindow(false, getScreenDetails));
    expect(result).toEqual({ kind: 'single' });
    expect(getScreenDetails).not.toHaveBeenCalled();
  });

  it('reports unsupported when isExtended is true but the API is missing', async () => {
    await expect(discoverPresentationScreens(fakeWindow(true))).resolves.toEqual({
      kind: 'unsupported',
    });
  });

  it('returns a placement plan when permission is available', async () => {
    const primary = screen({ label: 'Primary', isPrimary: true, isInternal: true });
    const secondary = screen({ label: 'Secondary', left: 1440 });
    const result = await discoverPresentationScreens(
      fakeWindow(true, async () => ({ screens: [primary, secondary], currentScreen: primary })),
    );
    expect(result.kind).toBe('ready');
    if (result.kind === 'ready') {
      expect(result.plan.presenter).toBe(primary);
      expect(result.plan.audience).toBe(secondary);
    }
  });

  it('distinguishes permission denial from other failures and single-screen results', async () => {
    await expect(
      discoverPresentationScreens(
        fakeWindow(true, async () => {
          throw { name: 'NotAllowedError' };
        }),
      ),
    ).resolves.toEqual({ kind: 'permission-denied' });

    await expect(
      discoverPresentationScreens(
        fakeWindow(true, async () => {
          throw new Error('screen enumeration failed');
        }),
      ),
    ).resolves.toEqual({ kind: 'failed' });

    const only = screen({ label: 'Only', isPrimary: true });
    await expect(
      discoverPresentationScreens(
        fakeWindow(true, async () => ({ screens: [only], currentScreen: only })),
      ),
    ).resolves.toEqual({ kind: 'single' });
  });
});

describe('screen placement capabilities', () => {
  it('detects the Window Management API surface', () => {
    expect(supportsWindowManagement(fakeWindow(true, async () => ({})))).toBe(true);
    expect(supportsWindowManagement(fakeWindow(false))).toBe(false);
  });

  it('fits and centers the presenter window inside the target screen work area', () => {
    const target = screen({
      label: 'Built-in',
      availTop: 24,
      availHeight: 876,
    });
    const bounds = presenterWindowBounds(target);
    expect(bounds).toEqual({ width: 1160, height: 828, left: 140, top: 48 });
    const features = presenterWindowFeatures(target);
    expect(features).toContain('width=1160');
    expect(features).toContain('height=828');
    expect(features).toContain('left=140');
    expect(features).toContain('top=48');
    expect(presenterWindowFeatures()).toContain('width=1160');
    expect(presenterWindowBounds(null)).toBeNull();
  });
});
