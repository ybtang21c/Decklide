import { scanFileListWorkspace } from '../files/fsAccess';
import type { WorkspaceScan } from '../files/fsAccess';

import {
  BUNDLED_EXAMPLE_DEFAULT_FILE,
  BUNDLED_EXAMPLE_FILES,
  BUNDLED_EXAMPLE_ROOT_NAME,
} from './bundledExampleFiles';

export { BUNDLED_EXAMPLE_DEFAULT_FILE } from './bundledExampleFiles';

function bundledExampleUrl(relativePath: string): URL {
  const base = new URL(
    `${import.meta.env.BASE_URL}examples/decklide-tour/slides/`,
    window.location.origin,
  );
  return new URL(relativePath, base);
}

async function fetchBundledExampleFile(relativePath: string): Promise<File> {
  const response = await fetch(bundledExampleUrl(relativePath));
  if (!response.ok) {
    throw new Error(`示例文件加载失败：${relativePath}（HTTP ${response.status}）`);
  }
  const blob = await response.blob();
  const fileName = relativePath.split('/').at(-1) ?? relativePath;
  const file = new File([blob], fileName, {
    type: blob.type || 'application/octet-stream',
    lastModified: 0,
  });
  Object.defineProperty(file, 'webkitRelativePath', {
    value: `${BUNDLED_EXAMPLE_ROOT_NAME}/${relativePath}`,
    configurable: true,
  });
  return file;
}

/**
 * Fetch the bundled example into an in-memory workspace. No file handles are
 * created, so the workspace is read-only, never enters recent-workspace
 * storage, and uses the same scanner/asset resolver as folder and file-input
 * workspaces.
 */
export async function loadBundledExampleWorkspace(): Promise<WorkspaceScan> {
  const files = await Promise.all(BUNDLED_EXAMPLE_FILES.map(fetchBundledExampleFile));
  const scan = await scanFileListWorkspace(files, BUNDLED_EXAMPLE_ROOT_NAME);
  if (!scan.documents.some((document) => document.name === BUNDLED_EXAMPLE_DEFAULT_FILE)) {
    throw new Error(`内置示例缺少默认文档：${BUNDLED_EXAMPLE_DEFAULT_FILE}`);
  }
  return { ...scan, sourceKind: 'sample' };
}
