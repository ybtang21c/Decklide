import { describe, expect, it, vi } from 'vitest';
import {
  discoverPresentationScreens,
  planPresentationScreens,
  presenterWindowFeatures,
  supportsWindowManagement,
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
  it('moves the audience to an external screen when the current screen is internal', () => {
    const internal = screen({ label: 'Built-in', isPrimary: true, isInternal: true });
    const external = screen({ label: 'External', left: 1440 });
    const plan = planPresentationScreens([internal, external], internal);
    expect(plan).not.toBeNull();
    expect(plan?.audience).toBe(external);
    expect(plan?.presenter).toBe(internal);
    expect(plan?.moveAudience).toBe(true);
  });

  it('keeps the audience on an external screen and puts the presenter on the internal screen', () => {
    const internal = screen({ label: 'Built-in', isPrimary: true, isInternal: true });
    const external = screen({ label: 'External', left: 1440, isPrimary: false });
    const plan = planPresentationScreens([internal, external], external);
    expect(plan).not.toBeNull();
    expect(plan?.audience).toBe(external);
    expect(plan?.presenter).toBe(internal);
    expect(plan?.moveAudience).toBe(false);
  });

  it('prefers the primary screen for the presenter when no internal screen is identified', () => {
    const primary = screen({ label: 'Primary', isPrimary: true });
    const secondary = screen({ label: 'Secondary', left: 1440 });
    const plan = planPresentationScreens([primary, secondary], secondary);
    expect(plan).not.toBeNull();
    expect(plan?.audience).toBe(secondary);
    expect(plan?.presenter).toBe(primary);
    expect(plan?.moveAudience).toBe(false);
  });

  it('routes the presenter to the remaining screen when the current screen is primary', () => {
    const primary = screen({ label: 'Primary', isPrimary: true });
    const secondary = screen({ label: 'Secondary', left: 1440 });
    const plan = planPresentationScreens([primary, secondary], primary);
    expect(plan).not.toBeNull();
    expect(plan?.audience).toBe(primary);
    expect(plan?.presenter).toBe(secondary);
    expect(plan?.moveAudience).toBe(false);
  });

  it('returns null for a single-screen setup', () => {
    const only = screen({ isPrimary: true, isInternal: true });
    expect(planPresentationScreens([only], only)).toBeNull();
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
    const internal = screen({ label: 'Built-in', isPrimary: true, isInternal: true });
    const external = screen({ label: 'External', left: 1440 });
    const result = await discoverPresentationScreens(
      fakeWindow(true, async () => ({ screens: [internal, external], currentScreen: internal })),
    );
    expect(result.kind).toBe('ready');
    if (result.kind === 'ready') {
      expect(result.plan.audience).toBe(external);
      expect(result.plan.presenter).toBe(internal);
      expect(result.plan.moveAudience).toBe(true);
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
      left: 0,
      top: 0,
      availLeft: 0,
      availTop: 24,
      availWidth: 1440,
      availHeight: 876,
    });
    const features = presenterWindowFeatures(target);
    expect(features).toContain('width=1160');
    expect(features).toContain('height=828');
    expect(features).toContain('left=140');
    expect(features).toContain('top=48');
    expect(presenterWindowFeatures()).toContain('width=1160');
  });
});
