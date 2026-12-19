import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
  BUNDLED_EXAMPLE_DEFAULT_FILE,
  BUNDLED_EXAMPLE_FILES,
  BUNDLED_EXAMPLE_ROOT_NAME,
} from './bundledExampleFiles';

const versionRoot = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '../..',
);
const exampleRoot = path.join(versionRoot, 'public/examples/decklide-tour');
const slidesRoot = path.join(exampleRoot, 'slides');

function listFiles(directory: string, prefix = ''): string[] {
  const entries = fs.readdirSync(directory, { withFileTypes: true });
  return entries.flatMap((entry) => {
    const relative = prefix ? `${prefix}/${entry.name}` : entry.name;
    return entry.isDirectory()
      ? listFiles(path.join(directory, entry.name), relative)
      : [relative];
  });
}

describe('bundled example file list', () => {
  it('matches the public example slides exactly', () => {
    expect([...BUNDLED_EXAMPLE_FILES].sort()).toEqual(
      listFiles(slidesRoot).sort(),
    );
    expect(BUNDLED_EXAMPLE_FILES).toContain(BUNDLED_EXAMPLE_DEFAULT_FILE);
    expect(BUNDLED_EXAMPLE_ROOT_NAME).toBeTruthy();
  });

  it('ships the example README and screenshot gallery alongside the slides', () => {
    const readme = fs.readFileSync(path.join(exampleRoot, 'README.md'), 'utf8');
    const screenshots = listFiles(
      path.join(slidesRoot, 'media/screenshots'),
    ).filter((file) => file.endsWith('.png'));
    expect(screenshots).toHaveLength(10);
    for (const screenshot of screenshots) {
      expect(readme).toContain(`media/screenshots/${screenshot}`);
    }
  });
});
