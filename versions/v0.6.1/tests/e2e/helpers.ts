import path from 'node:path';
import { expect } from 'playwright/test';
import type { Page } from 'playwright/test';

export const imageFixtureRoot = path.resolve(
  process.cwd(),
  'tests/fixtures/images',
);

export const syntheticDsthemePath = path.resolve(
  process.cwd(),
  'tests/fixtures/themes/synthetic-studio.dstheme',
);

export const imageFixturePaths = [
  'demo.md',
  'assets/cover.png',
  'assets/side.png',
  'assets/demo.webm',
] as const;

export async function openSample(page: Page): Promise<void> {
  await page.goto('/');
  await page.getByRole('button', { name: '内置示例', exact: true }).click();
  await expect(page).toHaveTitle('Decklide 快速开始 — Decklide');
  await expect(page.locator('.dp-grid-card')).toHaveCount(23);
}

export async function openThemeDrawer(page: Page): Promise<void> {
  await page.getByRole('button', { name: '主题', exact: true }).click();
  await expect(page.locator('.dp-theme-tray')).toBeVisible();
  await page.getByRole('button', { name: '编辑主题', exact: true }).click();
  await expect(page.locator('.dp-drawer')).toBeVisible();
}

export async function openFixtureFolderViaInput(page: Page): Promise<void> {
  await page.goto('/');
  const input = page.locator('input[webkitdirectory]');
  await expect(input).toHaveCount(1);
  await input.setInputFiles(imageFixtureRoot);
  await expect(page.locator('.dp-grid-card')).toHaveCount(7);
  await expect(page).toHaveTitle('本地媒体验证 — Decklide');
}

export async function installFileDriver(
  page: Page,
  content: string,
  name = 'live.md',
): Promise<void> {
  await page.addInitScript(
    ({ content: initialContent, name: fileName }) => {
      const state = {
        content: initialContent,
        lastModified: 1700000000000,
        failReads: false,
        reads: 0,
        writes: 0,
      };
      (window as unknown as { __deckState: typeof state }).__deckState = state;
      const handle = {
        kind: 'file' as const,
        name: fileName,
        async getFile() {
          state.reads += 1;
          if (state.failReads) {
            throw new DOMException('file unavailable', 'NotFoundError');
          }
          return new File([state.content], fileName, {
            type: 'text/markdown',
            lastModified: state.lastModified,
          });
        },
        async queryPermission() {
          return 'granted';
        },
        async requestPermission() {
          return 'granted';
        },
        async createWritable() {
          state.writes += 1;
          throw new Error('Decklide must never request write access.');
        },
      };
      (window as unknown as { __deckHandle: typeof handle }).__deckHandle =
        handle;
      (
        window as unknown as {
          showOpenFilePicker: () => Promise<Array<typeof handle>>;
        }
      ).showOpenFilePicker = async () => [handle];
      const directory = {
        kind: 'directory' as const,
        name: 'driver-folder',
        async *values() {
          yield handle;
        },
      };
      (
        window as unknown as {
          showDirectoryPicker: () => Promise<typeof directory>;
        }
      ).showDirectoryPicker = async () => directory;
    },
    { content, name },
  );
}

export async function updateLiveFile(
  page: Page,
  content: string,
): Promise<void> {
  await page.evaluate((next) => {
    const state = (
      window as unknown as {
        __deckState: {
          content: string;
          lastModified: number;
          failReads: boolean;
          reads: number;
          writes: number;
        };
      }
    ).__deckState;
    state.content = next;
    state.lastModified += 2000;
  }, content);
}

export async function setLiveReadFailure(
  page: Page,
  fail: boolean,
): Promise<void> {
  await page.evaluate((shouldFail) => {
    const state = (
      window as unknown as {
        __deckState: { failReads: boolean; lastModified: number };
      }
    ).__deckState;
    state.failReads = shouldFail;
    state.lastModified += 2000;
  }, fail);
}

export async function liveState(page: Page): Promise<{
  content: string;
  failReads: boolean;
  reads: number;
  writes: number;
}> {
  return page.evaluate(() => {
    const state = (
      window as unknown as {
        __deckState: {
          content: string;
          failReads: boolean;
          reads: number;
          writes: number;
        };
      }
    ).__deckState;
    return {
      content: state.content,
      failReads: state.failReads,
      reads: state.reads,
      writes: state.writes,
    };
  });
}

export async function waitForServiceWorker(page: Page): Promise<void> {
  await page.evaluate(async () => {
    if (!('serviceWorker' in navigator)) {
      throw new Error('Service workers are not available.');
    }
    const registration = await navigator.serviceWorker.ready;
    if (!registration.active) {
      throw new Error('Service worker did not activate.');
    }
  });
  await page.reload({ waitUntil: 'load' });
  await expect
    .poll(() => page.evaluate(() => Boolean(navigator.serviceWorker.controller)))
    .toBe(true);
}
