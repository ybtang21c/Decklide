import type { LocalFontRef } from '../themes/schema';

export interface SystemFontInfo {
  family: string;
  style?: string;
  postscriptName?: string;
}

export interface ImportedFontInfo {
  id: string;
  family: string;
  style: string;
  fileName: string;
  importedAt: number;
}

interface ImportedFontRecord extends ImportedFontInfo {
  data: ArrayBuffer;
}

export interface FontRuntimeSnapshot {
  ready: boolean;
  systemFonts: SystemFontInfo[];
  importedFonts: ImportedFontInfo[];
  loadedImportedFontIds: string[];
  errors: string[];
}

interface LocalFontData {
  family?: string;
  style?: string;
  fullName?: string;
  postscriptName?: string;
}

interface LocalFontsWindow extends Window {
  queryLocalFonts?: (options?: {
    postscriptNames?: string[];
  }) => Promise<LocalFontData[]>;
}

const FONT_DB_NAME = 'deckup.v0.12.0.fonts';
const FONT_STORE_NAME = 'fonts';
const SYSTEM_FONT_CACHE_KEY = 'deckup.v0.12.0.local-fonts.v1';
const MAX_IMPORTED_FONT_BYTES = 25 * 1024 * 1024;
const SUPPORTED_FONT_EXTENSIONS = new Set(['ttf', 'otf', 'woff', 'woff2']);

const EMPTY_SNAPSHOT: FontRuntimeSnapshot = {
  ready: false,
  systemFonts: [],
  importedFonts: [],
  loadedImportedFontIds: [],
  errors: [],
};

let snapshot: FontRuntimeSnapshot = EMPTY_SNAPSHOT;
let loadPromise: Promise<void> | null = null;
const subscribers = new Set<() => void>();
const loadedFaces = new Map<string, FontFace>();

function setSnapshot(next: FontRuntimeSnapshot): void {
  snapshot = next;
  for (const subscriber of subscribers) subscriber();
}

export function subscribeFontRuntime(listener: () => void): () => void {
  subscribers.add(listener);
  return () => subscribers.delete(listener);
}

export function getFontRuntimeSnapshot(): FontRuntimeSnapshot {
  return snapshot;
}

export function cssFamilyForImportedFont(fontId: string): string {
  return `DeckUpLibrary_${fontId.replace(/[^A-Za-z0-9_-]/g, '_')}`;
}

export function isLocalFontAccessSupported(): boolean {
  if (typeof window === 'undefined') return false;
  if (window.isSecureContext === false) return false;
  return typeof (window as LocalFontsWindow).queryLocalFonts === 'function';
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function readSystemFontCache(): SystemFontInfo[] {
  if (typeof localStorage === 'undefined') return [];
  try {
    const raw = localStorage.getItem(SYSTEM_FONT_CACHE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    const list = Array.isArray(parsed)
      ? parsed
      : isRecord(parsed) && Array.isArray(parsed.fonts)
        ? parsed.fonts
        : [];
    const seen = new Set<string>();
    const fonts: SystemFontInfo[] = [];
    for (const item of list) {
      if (!isRecord(item) || typeof item.family !== 'string' || !item.family.trim()) {
        continue;
      }
      const family = item.family.trim();
      if (seen.has(family)) continue;
      seen.add(family);
      fonts.push({
        family,
        style: typeof item.style === 'string' ? item.style : undefined,
        postscriptName:
          typeof item.postscriptName === 'string' ? item.postscriptName : undefined,
      });
    }
    return fonts;
  } catch {
    return [];
  }
}

function writeSystemFontCache(fonts: SystemFontInfo[]): void {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(
      SYSTEM_FONT_CACHE_KEY,
      JSON.stringify({ version: 1, fonts }),
    );
  } catch {
    // The authorization remains usable for this session; fallback warnings
    // will reappear after reload if the cache could not be written.
  }
}

function openFontDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('当前环境不支持本地字体库存储'));
      return;
    }
    const request = indexedDB.open(FONT_DB_NAME, 1);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(FONT_STORE_NAME)) {
        db.createObjectStore(FONT_STORE_NAME, { keyPath: 'id' });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('无法打开本地字体库'));
  });
}

function requestResult<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('字体库操作失败'));
  });
}

async function readImportedFontRecords(): Promise<ImportedFontRecord[]> {
  const db = await openFontDb();
  try {
    const tx = db.transaction(FONT_STORE_NAME, 'readonly');
    const records = await requestResult(tx.objectStore(FONT_STORE_NAME).getAll());
    return (records as unknown[])
      .filter((item): item is ImportedFontRecord => {
        if (!isRecord(item)) return false;
        return (
          typeof item.id === 'string' &&
          typeof item.family === 'string' &&
          typeof item.fileName === 'string' &&
          typeof item.importedAt === 'number' &&
          item.data instanceof ArrayBuffer
        );
      })
      .map((item) => ({ ...item, style: item.style || '常规' }));
  } finally {
    db.close();
  }
}

async function writeImportedFontRecord(record: ImportedFontRecord): Promise<void> {
  const db = await openFontDb();
  try {
    const tx = db.transaction(FONT_STORE_NAME, 'readwrite');
    tx.objectStore(FONT_STORE_NAME).put(record);
    await new Promise<void>((resolve, reject) => {
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error('字体库写入失败'));
      tx.onabort = () => reject(tx.error ?? new Error('字体库写入被中止'));
    });
  } finally {
    db.close();
  }
}

async function deleteImportedFontRecord(id: string): Promise<void> {
  const db = await openFontDb();
  try {
    const tx = db.transaction(FONT_STORE_NAME, 'readwrite');
    tx.objectStore(FONT_STORE_NAME).delete(id);
    await new Promise<void>((resolve, reject) => {
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error('字体库删除失败'));
      tx.onabort = () => reject(tx.error ?? new Error('字体库删除被中止'));
    });
  } finally {
    db.close();
  }
}

async function registerImportedFont(record: ImportedFontRecord): Promise<void> {
  if (
    typeof FontFace === 'undefined' ||
    typeof document === 'undefined' ||
    !document.fonts
  ) {
    throw new Error('当前浏览器不支持本地字体加载');
  }
  if (loadedFaces.has(record.id)) return;
  const cssFamily = cssFamilyForImportedFont(record.id);
  const face = new FontFace(cssFamily, record.data);
  await face.load();
  document.fonts.add(face);
  loadedFaces.set(record.id, face);
}

function unregisterImportedFont(id: string): void {
  const face = loadedFaces.get(id);
  if (face && typeof document !== 'undefined' && document.fonts) {
    try {
      document.fonts.delete(face);
    } catch {
      // A best-effort cleanup; the font is no longer reachable by the library.
    }
  }
  loadedFaces.delete(id);
}

function publicImportedFonts(records: ImportedFontRecord[]): ImportedFontInfo[] {
  return records.map(({ data: _data, ...info }) => info);
}

function uniqueSystemFonts(fonts: LocalFontData[]): SystemFontInfo[] {
  const seen = new Set<string>();
  const output: SystemFontInfo[] = [];
  for (const font of fonts) {
    const family = typeof font.family === 'string' ? font.family.trim() : '';
    if (!family || seen.has(family)) continue;
    seen.add(family);
    output.push({
      family,
      style: typeof font.style === 'string' ? font.style : undefined,
      postscriptName:
        typeof font.postscriptName === 'string' ? font.postscriptName : undefined,
    });
  }
  return output.sort((a, b) => a.family.localeCompare(b.family));
}

export function ensureFontRuntimeLoaded(): Promise<void> {
  if (loadPromise) return loadPromise;
  loadPromise = (async () => {
    const systemFonts = readSystemFontCache();
    let records: ImportedFontRecord[] = [];
    const loadedIds: string[] = [];
    const errors: string[] = [];
    try {
      records = await readImportedFontRecords();
    } catch (error) {
      errors.push(
        `本地字体库读取失败：${error instanceof Error ? error.message : String(error)}`,
      );
    }
    for (const record of records) {
      try {
        await registerImportedFont(record);
        loadedIds.push(record.id);
      } catch (error) {
        errors.push(
          `导入字体“${record.family}”无法加载：${
            error instanceof Error ? error.message : String(error)
          }`,
        );
      }
    }
    setSnapshot({
      ready: true,
      systemFonts,
      importedFonts: publicImportedFonts(records),
      loadedImportedFontIds: loadedIds,
      errors,
    });
  })().catch((error) => {
    setSnapshot({
      ready: true,
      systemFonts: readSystemFontCache(),
      importedFonts: [],
      loadedImportedFontIds: [],
      errors: [
        `本地字体初始化失败：${error instanceof Error ? error.message : String(error)}`,
      ],
    });
  });
  return loadPromise;
}

export async function authorizeLocalFonts(): Promise<{
  ok: boolean;
  count?: number;
  error?: string;
}> {
  if (typeof window === 'undefined') {
    return { ok: false, error: '当前环境无法读取本机字体' };
  }
  if (window.isSecureContext === false) {
    return {
      ok: false,
      error: '本机字体读取需要安全上下文（HTTPS 或 localhost）',
    };
  }
  const query = (window as LocalFontsWindow).queryLocalFonts;
  if (typeof query !== 'function') {
    return {
      ok: false,
      error: '当前浏览器不支持 Local Font Access API；请使用支持该 API 的 Chromium 浏览器，或改用导入字体文件',
    };
  }
  try {
    const fonts = await query.call(window);
    const systemFonts = uniqueSystemFonts(fonts);
    writeSystemFontCache(systemFonts);
    setSnapshot({
      ...snapshot,
      systemFonts,
    });
    return { ok: true, count: systemFonts.length };
  } catch (error) {
    return {
      ok: false,
      error: `无法读取本机字体：${
        error instanceof Error ? error.message : String(error)
      }`,
    };
  }
}

function baseFontFamily(fileName: string): string {
  const withoutExtension = fileName.replace(/\.[^.]+$/, '');
  const cleaned = withoutExtension.replace(/[_]+/g, ' ').replace(/\s+/g, ' ').trim();
  return (cleaned || 'Imported font').slice(0, 80);
}

function inferFontStyle(fileName: string): string {
  const lower = fileName.toLowerCase();
  if (/italic|oblique/.test(lower)) return 'Italic';
  if (/bold|black|heavy/.test(lower)) return 'Bold';
  return '常规';
}

export async function importFontFile(file: File): Promise<{
  ok: boolean;
  font?: ImportedFontInfo;
  error?: string;
}> {
  const extension = file.name.split('.').pop()?.toLowerCase() ?? '';
  if (!SUPPORTED_FONT_EXTENSIONS.has(extension)) {
    return {
      ok: false,
      error: '仅支持 .ttf、.otf、.woff 和 .woff2 单字体文件',
    };
  }
  if (file.size <= 0) return { ok: false, error: '字体文件为空' };
  if (file.size > MAX_IMPORTED_FONT_BYTES) {
    return {
      ok: false,
      error: `字体文件超过 ${MAX_IMPORTED_FONT_BYTES / 1024 / 1024} MiB 上限`,
    };
  }
  try {
    await ensureFontRuntimeLoaded();
    const data = await file.arrayBuffer();
    const id =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : `font-${Date.now()}-${Math.random().toString(36).slice(2)}`;
    const record: ImportedFontRecord = {
      id,
      family: baseFontFamily(file.name),
      style: inferFontStyle(file.name),
      fileName: file.name,
      importedAt: Date.now(),
      data,
    };
    await registerImportedFont(record);
    try {
      await writeImportedFontRecord(record);
    } catch (error) {
      unregisterImportedFont(id);
      throw error;
    }
    const nextInfos = [...snapshot.importedFonts, publicImportedFonts([record])[0]];
    setSnapshot({
      ...snapshot,
      importedFonts: nextInfos,
      loadedImportedFontIds: [...new Set([...snapshot.loadedImportedFontIds, id])],
    });
    return { ok: true, font: publicImportedFonts([record])[0] };
  } catch (error) {
    return {
      ok: false,
      error: `导入失败：${error instanceof Error ? error.message : String(error)}`,
    };
  }
}

export async function clearLocalFontData(): Promise<{
  ok: boolean;
  error?: string;
}> {
  try {
    const db = await openFontDb();
    try {
      const tx = db.transaction(FONT_STORE_NAME, 'readwrite');
      tx.objectStore(FONT_STORE_NAME).clear();
      await new Promise<void>((resolve, reject) => {
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error ?? new Error('字体库清除失败'));
        tx.onabort = () => reject(tx.error ?? new Error('字体库清除被中止'));
      });
    } finally {
      db.close();
    }
  } catch (error) {
    return {
      ok: false,
      error: `清除字体库失败：${
        error instanceof Error ? error.message : String(error)
      }`,
    };
  }
  for (const id of [...loadedFaces.keys()]) unregisterImportedFont(id);
  loadedFaces.clear();
  if (typeof localStorage !== 'undefined') {
    localStorage.removeItem(SYSTEM_FONT_CACHE_KEY);
  }
  setSnapshot({
    ready: true,
    systemFonts: [],
    importedFonts: [],
    loadedImportedFontIds: [],
    errors: [],
  });
  return { ok: true };
}

export async function removeImportedFont(id: string): Promise<{
  ok: boolean;
  error?: string;
}> {
  try {
    await deleteImportedFontRecord(id);
    unregisterImportedFont(id);
    setSnapshot({
      ...snapshot,
      importedFonts: snapshot.importedFonts.filter((font) => font.id !== id),
      loadedImportedFontIds: snapshot.loadedImportedFontIds.filter(
        (fontId) => fontId !== id,
      ),
    });
    return { ok: true };
  } catch (error) {
    return {
      ok: false,
      error: `移除字体失败：${error instanceof Error ? error.message : String(error)}`,
    };
  }
}

function localRefAvailable(ref: LocalFontRef, runtime: FontRuntimeSnapshot): boolean {
  if (!runtime.ready) return false;
  if (ref.source === 'system') {
    return runtime.systemFonts.some((font) => font.family === ref.family);
  }
  return runtime.loadedImportedFontIds.includes(ref.fontId);
}

function quoteCssFamily(family: string): string {
  return `"${family.replaceAll('\\', '\\\\').replaceAll('"', '\\"')}"`;
}

/**
 * Resolve a block/inline `font="..."` token through the same P1 registry as
 * theme overrides. Built-in families are handled before this call; this adds
 * authorized system fonts and loaded imported fonts, with the theme's text
 * font (including its built-in fallback chain) behind them.
 */
export function resolveInlineLocalFontStack(
  family: string,
  runtime: FontRuntimeSnapshot,
  fallbackStack: string,
): string | undefined {
  const wanted = family.trim();
  if (!wanted) return undefined;
  const lowered = wanted.toLocaleLowerCase();
  const system =
    runtime.systemFonts.find((font) => font.family === wanted) ??
    runtime.systemFonts.find(
      (font) => font.family.toLocaleLowerCase() === lowered,
    );
  if (system) {
    return `${quoteCssFamily(system.family)}, ${fallbackStack}`;
  }
  const loadedIds = new Set(runtime.loadedImportedFontIds);
  const imported = runtime.importedFonts
    .filter(
      (font) =>
        loadedIds.has(font.id) &&
        (font.family === wanted ||
          font.family.toLocaleLowerCase() === lowered),
    )
    .sort((a, b) => b.importedAt - a.importedAt)[0];
  if (imported) {
    return `${quoteCssFamily(cssFamilyForImportedFont(imported.id))}, ${fallbackStack}`;
  }
  return undefined;
}

export function resolveLocalFontCssFamily(
  ref: LocalFontRef | undefined,
  runtime: FontRuntimeSnapshot | undefined,
): string | null {
  if (!ref || !runtime) return null;
  if (ref.source === 'system') {
    const available = runtime.systemFonts.some((font) => font.family === ref.family);
    return available ? ref.family : null;
  }
  const loaded = runtime.loadedImportedFontIds.includes(ref.fontId);
  return loaded ? cssFamilyForImportedFont(ref.fontId) : null;
}

export function localFontFallbackWarnings(
  theme: { fonts: Record<string, string>; localFonts?: Record<string, LocalFontRef> },
  runtime: FontRuntimeSnapshot,
): string[] {
  if (!runtime.ready || !theme.localFonts) return [];
  const messages: string[] = [];
  for (const [role, ref] of Object.entries(theme.localFonts)) {
    if (localRefAvailable(ref, runtime)) continue;
    const fallback = theme.fonts[role] ?? theme.fonts.body ?? '内置字体';
    const sourceLabel =
      ref.source === 'system'
        ? `本机字体“${ref.family}”`
        : `导入字体“${ref.family ?? ref.fontId}”`;
    const reason =
      ref.source === 'system'
        ? '未授权读取本机字体、字体未安装或当前浏览器不支持枚举'
        : '导入字体库中不存在或无法加载';
    messages.push(
      `角色 ${role} 的${sourceLabel}不可用（${reason}），已回退到内置字体“${fallback}”。`,
    );
  }
  return messages;
}
