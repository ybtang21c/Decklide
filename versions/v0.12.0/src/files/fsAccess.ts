/**
 * Read-only file access helpers for Decklide.
 *
 * The app never asks for write permission and exposes no API that can mutate a
 * user's Markdown or media. Chromium's File System Access API gives us read
 * handles; browsers without it fall back to static File objects (no automatic
 * refresh).
 */

import type { MediaIntrinsicInfo } from '../media/intrinsic';
import { readImageIntrinsicInfo } from '../media/intrinsic';
import { PdfRenderError, renderPdfFirstPage } from '../pdf/renderPdf';
import type { PdfAssetInfo, PdfErrorInfo } from '../pdf/types';

export type AssetKind = 'image' | 'video' | 'pdf';

export interface AssetEntry {
  path: string;
  name: string;
  kind: AssetKind;
  /** Display URL (images/videos: source; PDFs: rendered first-page PNG). */
  url: string;
  /** Original source file. PDFs keep the source PDF here, not the rendered PNG. */
  file: File;
  /** Logical size at 100% (DPI-aware for raster images; 72-dpi page box for PDFs). */
  mediaInfo?: MediaIntrinsicInfo;
  /** Source handle when available, used to refresh assets on manual reload. */
  handle?: PickedFileHandle | null;
  /** Self-contained PNG export representation for a rendered PDF first page. */
  exportFile?: File;
  exportFileName?: string;
  pdf?: PdfAssetInfo;
  pdfError?: PdfErrorInfo;
}

export interface PickedFileHandle {
  kind: 'file';
  name: string;
  getFile(): Promise<File>;
  isSameEntry?: (other: PickedFileHandle | PickedDirectoryHandle) => Promise<boolean>;
  queryPermission?: (descriptor?: { mode: 'read' }) => Promise<'granted' | 'denied' | 'prompt'>;
  requestPermission?: (descriptor?: { mode: 'read' }) => Promise<'granted' | 'denied' | 'prompt'>;
}

export interface PickedDirectoryHandle {
  kind: 'directory';
  name: string;
  values(): AsyncIterableIterator<PickedFileHandle | PickedDirectoryHandle>;
  isSameEntry?: (other: PickedFileHandle | PickedDirectoryHandle) => Promise<boolean>;
  queryPermission?: (descriptor?: { mode: 'read' }) => Promise<'granted' | 'denied' | 'prompt'>;
  requestPermission?: (descriptor?: { mode: 'read' }) => Promise<'granted' | 'denied' | 'prompt'>;
}

export type ReadPermissionState =
  | 'granted'
  | 'prompt'
  | 'denied'
  | 'unsupported';

export interface WorkspaceDocumentEntry {
  path: string;
  name: string;
  handle: PickedFileHandle | null;
  /** In-memory file for the directory-input fallback. */
  file?: File;
}

export interface WorkspaceScan {
  rootName: string;
  dirHandle: PickedDirectoryHandle | null;
  sourceKind: 'folder' | 'input-folder' | 'sample';
  documents: WorkspaceDocumentEntry[];
  assets: AssetEntry[];
}

export interface OpenedWorkspaceDocument {
  source: string;
  fileName: string;
  filePath: string;
  fileHandle: PickedFileHandle | null;
  lastModified: number;
  fileSize: number;
}

export interface OpenedDeckFromFolder {
  source: string;
  fileName: string;
  filePath: string;
  fileHandle: PickedFileHandle | null;
  dirHandle: PickedDirectoryHandle | null;
  assets: AssetEntry[];
  markdownFiles: string[];
  documents: WorkspaceDocumentEntry[];
  lastModified: number;
  fileSize: number;
}

export interface OpenedDeckFromFile {
  source: string;
  fileName: string;
  fileHandle: PickedFileHandle | null;
  assets: AssetEntry[];
  lastModified: number;
  fileSize: number;
}

interface PickerType {
  description?: string;
  accept: Record<string, string | string[]>;
}

interface FsWindow extends Window {
  showOpenFilePicker?: (options?: {
    multiple?: boolean;
    excludeAcceptAllOption?: boolean;
    types?: PickerType[];
    id?: string;
  }) => Promise<PickedFileHandle[]>;
  showDirectoryPicker?: (options?: {
    multiple?: boolean;
    mode?: 'read';
    id?: string;
  }) => Promise<PickedDirectoryHandle>;
}

const FS_WINDOW = window as unknown as FsWindow;
const MAX_SCAN_ENTRIES = 4000;
const MAX_SCAN_DEPTH = 8;

const IMAGE_EXTENSIONS = new Set([
  'png',
  'jpg',
  'jpeg',
  'gif',
  'webp',
  'svg',
  'avif',
  'bmp',
  'ico',
]);

const VIDEO_EXTENSIONS = new Set(['mp4', 'webm', 'ogv', 'mov', 'm4v']);
const PDF_EXTENSIONS = new Set(['pdf']);
const MARKDOWN_EXTENSIONS = new Set(['md', 'markdown', 'mdown', 'mkd']);

function isFileHandle(
  handle: PickedFileHandle | PickedDirectoryHandle,
): handle is PickedFileHandle {
  return handle.kind === 'file';
}

export function extensionOf(name: string): string {
  const match = /\.([a-z0-9]+)$/i.exec(name);
  return match ? match[1].toLowerCase() : '';
}

function isMarkdownFile(name: string): boolean {
  return MARKDOWN_EXTENSIONS.has(extensionOf(name));
}

function isPdfFileName(name: string): boolean {
  return PDF_EXTENSIONS.has(extensionOf(name));
}

function isAssetFile(name: string): boolean {
  const ext = extensionOf(name);
  return IMAGE_EXTENSIONS.has(ext) || VIDEO_EXTENSIONS.has(ext) || PDF_EXTENSIONS.has(ext);
}

function assetKind(name: string): AssetKind {
  const ext = extensionOf(name);
  if (VIDEO_EXTENSIONS.has(ext)) return 'video';
  if (PDF_EXTENSIONS.has(ext)) return 'pdf';
  return 'image';
}

export function supportsFileSystemAccess(): boolean {
  return typeof FS_WINDOW.showOpenFilePicker === 'function';
}

export function supportsDirectoryAccess(): boolean {
  return typeof FS_WINDOW.showDirectoryPicker === 'function';
}

export function normalizeAssetPath(input: string): string {
  let value = input.trim();
  try {
    value = decodeURIComponent(value);
  } catch {
    // Keep the original path when it is not valid percent-encoding.
  }
  value = value.split(/[?#]/, 1)[0] ?? value;
  value = value.replaceAll('\\', '/');
  const parts: string[] = [];
  for (const part of value.split('/')) {
    if (!part || part === '.') continue;
    if (part === '..') {
      if (parts.length > 0) parts.pop();
      continue;
    }
    parts.push(part);
  }
  return parts.join('/');
}

export function dirnameOf(path: string): string {
  const normalized = path.replaceAll('\\', '/');
  const index = normalized.lastIndexOf('/');
  return index === -1 ? '' : normalized.slice(0, index);
}

export function baseNameOf(path: string): string {
  const normalized = path.replaceAll('\\', '/');
  return normalized.split('/').filter(Boolean).pop() ?? normalized;
}

export function createAssetEntryResolver(
  assets: AssetEntry[],
  baseDir = '',
): (src: string) => AssetEntry | undefined {
  const assetByPath = new Map(assets.map((asset) => [asset.path, asset]));
  return (src: string) => {
    const normalized = normalizeAssetPath(src);
    if (!normalized) return undefined;
    const rooted = baseDir
      ? normalizeAssetPath(`${baseDir}/${normalized}`)
      : normalized;
    return assetByPath.get(rooted) ?? assetByPath.get(normalized);
  };
}

export function createAssetResolver(
  assets: AssetEntry[],
  baseDir = '',
): (src: string) => string | undefined {
  const entryResolver = createAssetEntryResolver(assets, baseDir);
  return (src: string) => entryResolver(src)?.url;
}

/**
 * Resolve Deckset-compatible 100% media dimensions using the same path rules
 * as createAssetResolver. Missing metadata intentionally returns undefined so
 * the renderer can fall back to the browser's natural pixel size.
 */
export function createAssetMediaInfoResolver(
  assets: AssetEntry[],
  baseDir = '',
): (src: string) => MediaIntrinsicInfo | undefined {
  const mediaInfoByPath = new Map<string, MediaIntrinsicInfo>();
  for (const asset of assets) {
    if (asset.mediaInfo) mediaInfoByPath.set(asset.path, asset.mediaInfo);
  }
  return (src: string) => {
    const normalized = normalizeAssetPath(src);
    if (!normalized) return undefined;
    const rooted = baseDir
      ? normalizeAssetPath(`${baseDir}/${normalized}`)
      : normalized;
    return mediaInfoByPath.get(rooted) ?? mediaInfoByPath.get(normalized);
  };
}

/** Resolve a local PDF rendering failure for a Markdown media reference. */
export function createAssetPdfErrorResolver(
  assets: AssetEntry[],
  baseDir = '',
): (src: string) => PdfErrorInfo | undefined {
  const errorByPath = new Map(
    assets.filter((asset) => asset.pdfError).map((asset) => [asset.path, asset.pdfError]),
  );
  return (src: string) => {
    const normalized = normalizeAssetPath(src);
    if (!normalized) return undefined;
    const rooted = baseDir
      ? normalizeAssetPath(`${baseDir}/${normalized}`)
      : normalized;
    return errorByPath.get(rooted) ?? errorByPath.get(normalized);
  };
}

export function revokeAssets(assets: AssetEntry[]): void {
  for (const asset of assets) {
    if (asset.url) URL.revokeObjectURL(asset.url);
  }
}

function makeAsset(
  file: File,
  path: string,
  handle?: PickedFileHandle | null,
): AssetEntry | null {
  if (!isAssetFile(file.name)) return null;
  return {
    path,
    name: file.name,
    kind: assetKind(file.name),
    file,
    handle: handle ?? null,
    url: URL.createObjectURL(file),
  };
}

/**
 * Read only the header area of image assets and record Deckset-compatible
 * logical dimensions (pixel dimensions adjusted by image DPI). A failure on
 * one asset degrades that asset to the browser natural-size fallback and never
 * prevents the folder from opening.
 */
function pdfExportName(path: string): string {
  const base = baseNameOf(path);
  const stem = base.replace(/\.pdf$/i, '');
  return `${stem || 'pdf-page'}.page1.png`;
}

function pdfErrorOf(error: unknown): PdfErrorInfo {
  if (error instanceof PdfRenderError) {
    return {
      code: error.code,
      message: error.message,
      ...(error.pageCount !== undefined ? { pageCount: error.pageCount } : {}),
    };
  }
  return {
    code: 'PDF_RENDER_FAILED',
    message: 'PDF 第一页渲染失败。',
  };
}

async function attachPdfAsset(asset: AssetEntry): Promise<AssetEntry> {
  try {
    const rendered = await renderPdfFirstPage(asset.file);
    if (asset.url) URL.revokeObjectURL(asset.url);
    const exportFileName = pdfExportName(asset.path);
    const exportFile = new File([rendered.blob], exportFileName, {
      type: 'image/png',
      lastModified: asset.file.lastModified,
    });
    return {
      ...asset,
      url: URL.createObjectURL(rendered.blob),
      mediaInfo: rendered.mediaInfo,
      exportFile,
      exportFileName,
      pdf: rendered.pdf,
      pdfError: undefined,
    };
  } catch (error) {
    if (asset.url) URL.revokeObjectURL(asset.url);
    return {
      ...asset,
      url: '',
      mediaInfo: undefined,
      exportFile: undefined,
      exportFileName: undefined,
      pdf: undefined,
      pdfError: pdfErrorOf(error),
    };
  }
}

async function attachAssetMediaInfo(assets: AssetEntry[]): Promise<AssetEntry[]> {
  return Promise.all(
    assets.map(async (asset) => {
      if (asset.kind === 'pdf') return attachPdfAsset(asset);
      if (asset.kind !== 'image') return asset;
      const mediaInfo = await readImageIntrinsicInfo(asset.file);
      return mediaInfo ? { ...asset, mediaInfo } : asset;
    }),
  );
}

/**
 * Rebuild a single asset from a newly read source file and render its type
 * specific view (intrinsic image metadata or PDF first page). Callers own the
 * old display URL and revoke it once the replacement is in state.
 */
export async function refreshAssetFromFile(
  asset: AssetEntry,
  file: File,
): Promise<AssetEntry> {
  const refreshed: AssetEntry = {
    ...asset,
    file,
    url: URL.createObjectURL(file),
    mediaInfo: undefined,
    exportFile: undefined,
    exportFileName: undefined,
    pdf: undefined,
    pdfError: undefined,
  };
  return (await attachAssetMediaInfo([refreshed]))[0];
}

/**
 * Re-read assets from their stored handles. Used by explicit reload (and
 * when a folder-backed file is refreshed) so image/video bytes can change
 * without touching the Markdown.
 */
export async function refreshAssetFiles(
  assets: AssetEntry[],
): Promise<AssetEntry[]> {
  const updated: AssetEntry[] = [];
  for (const asset of assets) {
    try {
      // Always allocate a fresh URL: the caller swaps in this list and the
      // previous asset URLs are revoked as a group.
      const file = asset.handle ? await asset.handle.getFile() : asset.file;
      const nextUrl = URL.createObjectURL(file);
      updated.push({
        ...asset,
        file,
        url: nextUrl,
        mediaInfo: undefined,
        exportFile: undefined,
        exportFileName: undefined,
        pdf: undefined,
        pdfError: undefined,
      });
    } catch {
      // The source handle became unreadable; fall back to the last readable
      // copy without reusing an object URL that the caller is about to revoke.
      const nextUrl = URL.createObjectURL(asset.file);
      updated.push({
        ...asset,
        url: nextUrl,
        mediaInfo: undefined,
        exportFile: undefined,
        exportFileName: undefined,
        pdf: undefined,
        pdfError: undefined,
      });
    }
  }
  return attachAssetMediaInfo(updated);
}

export async function pickMarkdownFile(): Promise<OpenedDeckFromFile | null> {
  if (!FS_WINDOW.showOpenFilePicker) return null;
  let handles: PickedFileHandle[];
  try {
    handles = await FS_WINDOW.showOpenFilePicker({
      multiple: false,
      types: [
        {
          description: 'Markdown',
          accept: {
            'text/markdown': ['.md', '.markdown'],
            'text/plain': ['.mdown', '.mkd'],
          },
        },
      ],
    });
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') return null;
    throw error;
  }
  const handle = handles[0];
  if (!handle) return null;
  const file = await handle.getFile();
  return {
    source: await file.text(),
    fileName: handle.name,
    fileHandle: handle,
    assets: [],
    lastModified: file.lastModified,
    fileSize: file.size,
  };
}

export async function queryReadPermission(
  handle: PickedFileHandle | PickedDirectoryHandle,
): Promise<ReadPermissionState> {
  if (!handle.queryPermission) return 'unsupported';
  try {
    return await handle.queryPermission({ mode: 'read' });
  } catch {
    // An unqueryable handle is treated as "not known granted"; an explicit
    // user action may still be able to request it.
    return 'prompt';
  }
}

/**
 * Ask the browser for read permission. Call this directly from a user gesture
 * (for example a click on "重新授权") before any unrelated await: Chromium can
 * reject a permission request once transient activation is gone.
 */
export async function requestReadPermission(
  handle: PickedFileHandle | PickedDirectoryHandle,
): Promise<ReadPermissionState> {
  if (!handle.requestPermission) return queryReadPermission(handle);
  return handle.requestPermission({ mode: 'read' });
}

export async function ensureDirectoryReadPermission(
  directory: PickedDirectoryHandle,
): Promise<boolean> {
  const state = await queryReadPermission(directory);
  if (state === 'granted' || state === 'unsupported') return true;
  if (state === 'denied' || !directory.requestPermission) return false;
  const requested = await requestReadPermission(directory);
  return requested === 'granted' || requested === 'unsupported';
}

export async function pickWorkspaceFolder(): Promise<{
  directory: PickedDirectoryHandle;
  scan: WorkspaceScan;
} | null> {
  if (!FS_WINDOW.showDirectoryPicker) return null;
  let directory: PickedDirectoryHandle;
  try {
    directory = await FS_WINDOW.showDirectoryPicker({ mode: 'read' });
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') return null;
    throw error;
  }
  const scan = await scanDirectoryWorkspace(directory);
  return { directory, scan };
}

/**
 * Scan a directory as a P1 workspace. Only top-level Markdown files become
 * documents; image/video assets may come from subdirectories within the
 * selected root. Nothing outside that root is read.
 */
export async function scanDirectoryWorkspace(
  directory: PickedDirectoryHandle,
): Promise<WorkspaceScan> {
  const allowed = await ensureDirectoryReadPermission(directory);
  if (!allowed) {
    throw new Error('未获得该文件夹的读取权限，无法打开工作区。');
  }

  let scanned = 0;
  let nestedMarkdownCount = 0;
  const documents: WorkspaceDocumentEntry[] = [];
  const assets: AssetEntry[] = [];

  async function visit(
    dir: PickedDirectoryHandle,
    prefix: string,
    depth: number,
  ): Promise<void> {
    if (depth > MAX_SCAN_DEPTH) return;
    for await (const entry of dir.values()) {
      scanned += 1;
      if (scanned > MAX_SCAN_ENTRIES) {
        throw new Error('文件夹内容过多，请选择较小的演示目录。');
      }
      if (entry.name.startsWith('.') && entry.kind === 'directory') continue;
      const path = prefix ? `${prefix}/${entry.name}` : entry.name;

      if (isFileHandle(entry)) {
        if (isMarkdownFile(entry.name)) {
          if (depth === 0) {
            documents.push({ path, name: entry.name, handle: entry });
          } else {
            nestedMarkdownCount += 1;
          }
          continue;
        }
        if (isAssetFile(entry.name)) {
          try {
            const file = await entry.getFile();
            if (file.size > 100 * 1024 * 1024 && !isPdfFileName(entry.name)) continue;
            const asset = makeAsset(file, path, entry);
            if (asset) assets.push(asset);
          } catch {
            // A single unreadable asset should not prevent opening the workspace.
          }
        }
        continue;
      }

      if (
        entry.name === 'node_modules' ||
        entry.name === '.git' ||
        entry.name === 'dist'
      ) {
        continue;
      }
      await visit(entry, path, depth + 1);
    }
  }

  try {
    await visit(directory, '', 0);
  } catch (error) {
    revokeAssets(assets);
    throw error;
  }

  if (documents.length === 0) {
    revokeAssets(assets);
    if (nestedMarkdownCount > 0) {
      throw new Error(
        `工作区只列出顶层 Markdown；在子目录中发现 ${nestedMarkdownCount} 个 Markdown 文件，请直接选择相应子目录。`,
      );
    }
    throw new Error('所选文件夹顶层没有 Markdown 文件。');
  }

  documents.sort((a, b) => a.name.localeCompare(b.name));
  return {
    rootName: directory.name,
    dirHandle: directory,
    sourceKind: 'folder',
    documents,
    assets: await attachAssetMediaInfo(assets),
  };
}

export async function scanFileListWorkspace(
  files: File[],
  preferredDirectoryName?: string,
): Promise<WorkspaceScan> {
  const directoryFiles = files as Array<File & { webkitRelativePath?: string }>;
  const paths = directoryFiles.map(
    (file) => file.webkitRelativePath || file.name,
  );
  const rootName = paths[0]?.split('/')[0] || preferredDirectoryName || '';
  const documents: WorkspaceDocumentEntry[] = [];
  const assets: AssetEntry[] = [];
  let scanned = 0;
  let nestedMarkdownCount = 0;

  for (const entry of directoryFiles) {
    scanned += 1;
    if (scanned > MAX_SCAN_ENTRIES) {
      throw new Error('文件夹内容过多，请选择较小的演示目录。');
    }
    const relative = (entry.webkitRelativePath || entry.name).replaceAll('\\', '/');
    const parts = relative.split('/');
    if (rootName && parts[0] === rootName) parts.shift();
    const path = parts.join('/');
    if (!path) continue;
    const nested = parts.length > 1;
    if (isMarkdownFile(entry.name)) {
      if (nested) {
        nestedMarkdownCount += 1;
      } else {
        documents.push({ path, name: entry.name, handle: null, file: entry });
      }
      continue;
    }
    if (isAssetFile(entry.name)) {
      const asset = makeAsset(entry, path);
      if (asset) assets.push(asset);
    }
  }

  if (documents.length === 0) {
    revokeAssets(assets);
    if (nestedMarkdownCount > 0) {
      throw new Error(
        `工作区只列出顶层 Markdown；在子目录中发现 ${nestedMarkdownCount} 个 Markdown 文件，请直接选择相应子目录。`,
      );
    }
    throw new Error('所选文件夹顶层没有 Markdown 文件。');
  }

  documents.sort((a, b) => a.name.localeCompare(b.name));
  return {
    rootName,
    dirHandle: null,
    sourceKind: 'input-folder',
    documents,
    assets: await attachAssetMediaInfo(assets),
  };
}

export async function readWorkspaceDocument(
  entry: WorkspaceDocumentEntry,
): Promise<OpenedWorkspaceDocument> {
  const file = entry.file ?? (entry.handle ? await entry.handle.getFile() : null);
  if (!file) throw new Error('无法读取工作区文档。');
  return {
    source: await file.text(),
    fileName: file.name,
    filePath: entry.path,
    fileHandle: entry.handle,
    lastModified: file.lastModified,
    fileSize: file.size,
  };
}

export async function pickDeckFolder(): Promise<OpenedDeckFromFolder | null> {
  const picked = await pickWorkspaceFolder();
  if (!picked) return null;
  const selected = picked.scan.documents[0];
  if (!selected) {
    revokeAssets(picked.scan.assets);
    throw new Error('所选文件夹顶层没有 Markdown 文件。');
  }
  const document = await readWorkspaceDocument(selected);
  return {
    ...document,
    dirHandle: picked.scan.dirHandle,
    assets: picked.scan.assets,
    markdownFiles: picked.scan.documents.map((item) => item.path),
    documents: picked.scan.documents,
  };
}

/**
 * Scan a directory handle obtained from a picker or drag/drop. Read-only: this
 * only enumerates entries, reads files, and creates object URLs.
 */
export async function openDeckFromDirectoryHandle(
  directory: PickedDirectoryHandle,
): Promise<OpenedDeckFromFolder> {
  const scan = await scanDirectoryWorkspace(directory);
  const selected = scan.documents[0];
  if (!selected) {
    revokeAssets(scan.assets);
    throw new Error('所选文件夹顶层没有 Markdown 文件。');
  }
  const document = await readWorkspaceDocument(selected);
  return {
    ...document,
    dirHandle: scan.dirHandle,
    assets: scan.assets,
    markdownFiles: scan.documents.map((item) => item.path),
    documents: scan.documents,
  };
}

/** Open a single file handle obtained from a drag/drop item. */
export async function openDeckFromFileHandle(
  handle: PickedFileHandle,
): Promise<OpenedDeckFromFile> {
  const file = await handle.getFile();
  return {
    source: await file.text(),
    fileName: handle.name,
    fileHandle: handle,
    assets: [],
    lastModified: file.lastModified,
    fileSize: file.size,
  };
}

export async function openMarkdownFromInput(file: File): Promise<OpenedDeckFromFile> {
  return {
    source: await file.text(),
    fileName: file.name,
    fileHandle: null,
    assets: [],
    lastModified: file.lastModified,
    fileSize: file.size,
  };
}

/**
 * Fallback for browsers without showDirectoryPicker: gather files selected with
 * a webkitdirectory input. There is no read handle, so this mode cannot
 * automatically refresh from disk; it still supports local assets.
 */
export async function openDeckFromFileList(
  files: File[],
  preferredDirectoryName?: string,
): Promise<OpenedDeckFromFolder> {
  const scan = await scanFileListWorkspace(files, preferredDirectoryName);
  const selected = scan.documents[0];
  if (!selected) {
    revokeAssets(scan.assets);
    throw new Error('所选文件夹顶层没有 Markdown 文件。');
  }
  const document = await readWorkspaceDocument(selected);
  return {
    ...document,
    dirHandle: null,
    assets: scan.assets,
    markdownFiles: scan.documents.map((item) => item.path),
    documents: scan.documents,
  };
}

export function downloadTextFile(
  filename: string,
  content: string,
  mime = 'text/plain;charset=utf-8',
): void {
  const blob = new Blob([content], { type: mime });
  downloadBlobFile(filename, blob);
}

export function downloadBlobFile(filename: string, blob: Blob): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 4000);
}
