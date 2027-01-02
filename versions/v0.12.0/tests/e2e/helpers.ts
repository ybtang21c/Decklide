import path from 'node:path';
import { expect } from 'playwright/test';
import type { Page } from 'playwright/test';

export const imageFixtureRoot = path.resolve(
  process.cwd(),
  'tests/fixtures/images',
);

export const pdfFixtureRoot = path.resolve(
  process.cwd(),
  'tests/fixtures/pdf',
);

export const presenterNavigationFixtureRoot = path.resolve(
  process.cwd(),
  'tests/fixtures/presenter-navigation',
);

export const presenterNavigationLargeFixtureRoot = path.resolve(
  process.cwd(),
  'tests/fixtures/presenter-navigation-large',
);

export const screenControlsFixtureRoot = path.resolve(
  process.cwd(),
  'tests/fixtures/screen-controls',
);

export const aspectRatioFixtureRoot = path.resolve(
  process.cwd(),
  'tests/fixtures/aspect-ratio',
);

export const renderStabilityFixtureRoot = path.resolve(
  process.cwd(),
  'tests/fixtures/render-stability',
);

export const renderStabilitySingleFixtureRoot = path.resolve(
  process.cwd(),
  'tests/fixtures/render-stability-single',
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

export async function openFixtureDirectory(
  page: Page,
  folderPath: string,
  expectedCards: number,
): Promise<void> {
  await page.goto('/');
  const input = page.locator('input[webkitdirectory]');
  await expect(input).toHaveCount(1);
  await input.setInputFiles(folderPath);
  await expect(page.locator('.dp-grid-card')).toHaveCount(expectedCards, {
    timeout: 30_000,
  });
}

export async function openPdfFixtureFolder(
  page: Page,
  folder: 'layout' | 'options' | 'errors' | 'security',
): Promise<void> {
  await page.goto('/');
  const input = page.locator('input[webkitdirectory]');
  await expect(input).toHaveCount(1);
  await input.setInputFiles(path.join(pdfFixtureRoot, folder));
  await expect(page.locator('.dp-grid-card').first()).toBeVisible();
}

export interface PdfWorkspaceDriverOptions {
  markdown: string;
  pdfBase64: string;
  dirName: string;
  pdfName?: string;
  markdownName?: string;
}

/**
 * Build a real OPFS-backed folder with a Markdown file and one PDF. It lets a
 * test use the same File System Access path as a real folder, modify the PDF
 * externally, and verify read-only source behavior without native pickers.
 */
export async function installPdfWorkspaceDriver(
  page: Page,
  options: PdfWorkspaceDriverOptions,
): Promise<void> {
  await page.addInitScript(
    ({ markdown, pdfBase64, dirName, pdfName, markdownName }) => {
      const decodeBase64 = (value: string): Uint8Array<ArrayBuffer> => {
        const binary = atob(value);
        const bytes = new Uint8Array(new ArrayBuffer(binary.length));
        for (let index = 0; index < binary.length; index += 1) {
          bytes[index] = binary.charCodeAt(index);
        }
        return bytes;
      };
      const writeText = async (
        dir: FileSystemDirectoryHandle,
        name: string,
        text: string,
      ): Promise<void> => {
        const handle = await dir.getFileHandle(name, { create: true });
        const writable = await handle.createWritable();
        await writable.write(text);
        await writable.close();
      };
      const writePdf = async (
        dir: FileSystemDirectoryHandle,
        base64: string,
      ): Promise<void> => {
        const handle = await dir.getFileHandle(pdfName, { create: true });
        const writable = await handle.createWritable();
        await writable.write(decodeBase64(base64));
        await writable.close();
      };
      const getDir = async (): Promise<FileSystemDirectoryHandle> => {
        const root = await navigator.storage.getDirectory();
        return root.getDirectoryHandle(dirName, { create: true });
      };
      let seed: Promise<FileSystemDirectoryHandle> | null = null;
      const ensureSeed = (): Promise<FileSystemDirectoryHandle> => {
        if (!seed) {
          seed = (async () => {
            const dir = await getDir();
            await writeText(dir, markdownName, markdown);
            await writePdf(dir, pdfBase64);
            return dir;
          })();
        }
        return seed;
      };

      (window as unknown as {
        __pdfDriver: {
          writePdfBase64: (value: string) => Promise<void>;
          removePdf: () => Promise<void>;
          readMarkdown: () => Promise<string>;
        };
      }).__pdfDriver = {
        async writePdfBase64(value: string) {
          const dir = await ensureSeed();
          await writePdf(dir, value);
        },
        async removePdf() {
          const dir = await ensureSeed();
          await dir.removeEntry(pdfName);
        },
        async readMarkdown() {
          const dir = await ensureSeed();
          return (await (await dir.getFileHandle(markdownName)).getFile()).text();
        },
      };

      (window as unknown as {
        showOpenFilePicker: () => Promise<FileSystemFileHandle[]>;
      }).showOpenFilePicker = async () => {
        const dir = await ensureSeed();
        return [await dir.getFileHandle(markdownName)];
      };
      (window as unknown as {
        showDirectoryPicker: () => Promise<FileSystemDirectoryHandle>;
      }).showDirectoryPicker = async () => ensureSeed();
    },
    {
      markdown: options.markdown,
      pdfBase64: options.pdfBase64,
      dirName: options.dirName,
      pdfName: options.pdfName ?? 'demo.pdf',
      markdownName: options.markdownName ?? 'demo.md',
    },
  );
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
