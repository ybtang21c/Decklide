import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import type { ChangeEvent, DragEvent } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import { TopBar } from './components/TopBar';
import { EmptyState } from './components/EmptyState';
import { SlideGridView } from './components/SlideGridView';
import { SingleSlideView } from './components/SingleSlideView';
import { SlidePrefetch } from './components/SlidePrefetch';
import { ThemeTray } from './components/ThemeTray';
import { RightDrawer } from './components/RightDrawer';
import { ThemeStudio } from './components/ThemeStudio';
import { ThemeCodeModal } from './components/ThemeCodeModal';
import { DsthemeImportModal } from './components/DsthemeImportModal';
import { SettingsPanel } from './components/SettingsPanel';
import { WorkspaceChooserModal } from './components/WorkspaceChooserModal';
import { ExportPopover } from './components/ExportPopover';
import { ExportStage } from './components/ExportStage';
import { PresentOverlay } from './components/PresentOverlay';
import { parseDeck } from './deck/parser';
import { footnoteSlidePrefix } from './deck/slideIdentity';
import { analyzeSlide, collectIssues, dedupeWarnings } from './deck/analysis';
import type { SlideRenderWarning } from './deck/analysis';
import { DEFAULT_ASPECT_RATIO, getAspectRatioDimensions, visibleSlides } from './deck/types';
import type { Deck, Slide } from './deck/types';
import type { BuiltinThemeEntry } from './themes/builtins';
import {
  cloneTheme,
  newThemeId,
  parseThemeJson,
  THEME_JSON_MAX_BYTES,
  validateThemeObject,
} from './themes/schema';
import type { DeckTheme, ThemeValidationError } from './themes/schema';
import {
  copyBuiltinTheme,
  duplicateTheme,
  isThemeNameAvailable,
  loadCustomThemes,
  resolveTheme,
  saveCustomThemes,
  type ResolvedTheme,
  type ThemeChoice,
} from './themes/custom';
import {
  baseNameOf,
  createAssetEntryResolver,
  createAssetMediaInfoResolver,
  createAssetPdfErrorResolver,
  createAssetResolver,
  normalizeAssetPath,
  downloadBlobFile,
  downloadTextFile,
  openDeckFromFileHandle,
  openMarkdownFromInput,
  pickMarkdownFile,
  queryReadPermission,
  requestReadPermission,
  pickWorkspaceFolder,
  readWorkspaceDocument,
  refreshAssetFiles,
  refreshAssetFromFile,
  revokeAssets,
  scanDirectoryWorkspace,
  scanFileListWorkspace,
  supportsDirectoryAccess,
  supportsFileSystemAccess,
} from './files/fsAccess';
import type {
  AssetEntry,
  PickedDirectoryHandle,
  PickedFileHandle,
  ReadPermissionState,
  WorkspaceDocumentEntry,
  WorkspaceScan,
} from './files/fsAccess';
import {
  clearRecentWorkspaces,
  loadRecentWorkspaces,
  newWorkspaceId,
  saveRecentWorkspaces,
} from './files/workspaceStore';
import type { RecentWorkspace } from './files/workspaceStore';
import { watchMarkdownFile } from './files/sourceWatch';
import type { RenderEnv } from './markdown/env';
import { getSlideBuildStepCount } from './markdown/render';
import { useFontRuntime } from './fonts/useFontRuntime';
import {
  clearLocalFontData,
  localFontFallbackWarnings,
  resolveInlineLocalFontStack,
} from './fonts/runtime';
import { themeTextFallbackStack } from './themes/css';
import {
  createDsthemeFailureReport,
  DSTHEME_MAX_BYTES,
  parseDstheme,
} from './themes/dstheme';
import type { DsthemeReport } from './themes/dstheme';
import {
  loadDsthemeProvenance,
  provenanceRecordFromReport,
  saveDsthemeProvenance,
} from './themes/dsthemeProvenance';
import type { DsthemeProvenanceRecord } from './themes/dsthemeProvenance';
import { buildHtmlExport } from './export/htmlExport';
import { APP_VERSION, REQUIREMENTS_BASELINE } from './appInfo';
import {
  BUNDLED_EXAMPLE_DEFAULT_FILE,
  loadBundledExampleWorkspace,
} from './data/bundledExample';
import {
  clearRemoteResourceLibrary,
  getRemoteResourceLibrarySnapshot,
  refreshRemoteResourceLibrary,
  removeRemoteResourceFromLibrary,
  useRemoteResourceLibrary,
} from './remote/library';
import type { CachedRemoteResource, RemoteLibrarySnapshot } from './remote/library';
import { prepareRemoteImages } from './remote/download';
import type { RemoteImagePreparationResult } from './remote/download';
import { collectDeckMediaReferences } from './remote/references';
import type { DeckMediaReferences } from './remote/references';
import { buildPreflightSummary } from './remote/preflight';
import { isRemoteMediaSource, normalizeRemoteMediaUrl, remoteHostsForUrls } from './remote/url';
import {
  buildPresenterUrl,
  markPresentationEnded,
  PRESENTATION_COMMAND_KEY,
  readPresentationCommand,
  writePresentationSnapshot,
} from './presentation/session';
import {
  discoverPresentationScreens,
  presenterWindowBounds,
  presenterWindowFeatures,
  swapPresentationScreenPlan,
  PRESENTER_WINDOW_NAME,
  type PresentationScreen,
  type PresentationScreenPlan,
} from './presentation/display';
import { useScreenWakeLock } from './presentation/wakeLock';
import type {
  AuxPanel,
  DrawerTab,
  OfflineJobProgress,
  PreflightPdfReport,
  PreflightSummary,
  SourceKind,
  SyncNotice,
  ThemeDraft,
  ViewMode,
  ViewerIssue,
} from './types/viewer';

const SETTINGS_STORAGE_KEY = 'deckup.v0.12.0.settings.v1';

interface DocumentOfflineOverrides {
  allowRemoteImages?: boolean;
  autoOfflinePrepare?: boolean;
}

interface StoredSettings {
  allowRemoteImages?: boolean;
  autoOfflinePrepare?: boolean;
  allowDeepAutoscale?: boolean;
  autoPresenter?: boolean;
  documentOfflineOverrides?: Record<string, DocumentOfflineOverrides>;
  drawerTab?: DrawerTab;
}

interface LoadedWorkspace {
  id: string | null;
  rootName: string;
  dirHandle: PickedDirectoryHandle | null;
  documents: WorkspaceDocumentEntry[];
  activePath: string;
  sourceKind: 'folder' | 'input-folder' | 'sample';
}

interface LoadedDocument {
  source: string;
  fileName: string;
  sourceKind: SourceKind;
  fileHandle: PickedFileHandle | null;
  dirHandle: PickedDirectoryHandle | null;
  assets: AssetEntry[];
  assetBaseDir: string;
  filePath: string;
  lastModified: number;
  fileSize: number;
  workspace?: LoadedWorkspace | null;
}

interface DocumentPermissionSnapshot {
  fileHandle: PickedFileHandle | null;
  dirHandle: PickedDirectoryHandle | null;
  file: ReadPermissionState;
  directory: ReadPermissionState;
}

function documentSettingsKey(document: LoadedDocument | null): string | null {
  if (!document) return null;
  if (document.workspace) {
    const workspaceId = document.workspace.id ?? `name:${document.workspace.rootName}`;
    return `workspace:${workspaceId}:${document.workspace.activePath || document.filePath}`;
  }
  // Single-file handles are not persisted by the app yet. A file-name key
  // keeps the per-document override useful within that scope and is documented
  // as a limitation; workspace documents use the stable workspace/path key.
  return `file:${document.fileName}`;
}


function describeOfflineDependencies(preflight: PreflightSummary): string[] {
  const lines: string[] = [];
  if (preflight.localMissing > 0) {
    lines.push(`本地资源缺失：${preflight.localMissing} 处`);
  }
  if (preflight.remoteImages > 0) {
    lines.push(
      `未缓存远程图片：${preflight.remoteImages} 张（已缓存 ${preflight.remoteImagesCached}/${preflight.remoteImagesTotal}）`,
    );
  }
  if (preflight.remoteVideos > 0) {
    lines.push(`远程视频/在线媒体：${preflight.remoteVideos} 处（当前不支持离线缓存）`);
  }
  if (preflight.remoteCacheError) {
    lines.push(`应用本地资源库错误：${preflight.remoteCacheError}`);
  }
  const failedPdfs = preflight.pdfAssets.filter(
    (pdf) => pdf.status === 'failed',
  );
  if (failedPdfs.length > 0) {
    lines.push(`本地 PDF 无法渲染：${failedPdfs.length} 个`);
    for (const pdf of failedPdfs.slice(0, 5)) {
      lines.push(`  - ${pdf.path}：${pdf.error ?? '无法显示第一页'}`);
    }
    if (failedPdfs.length > 5) {
      lines.push(`  - 其余 ${failedPdfs.length - 5} 个请查看设置中的离线检查。`);
    }
  }
  const affected = preflight.slides.filter((slide) => slide.status !== 'ready');
  for (const slide of affected.slice(0, 12)) {
    const parts: string[] = [];
    if (slide.missingLocal.length > 0) {
      parts.push(`缺失本地资源 ${slide.missingLocal.length} 处`);
    }
    const uncachedImages = slide.remoteImages.filter(
      (image) => image.status !== 'cached',
    ).length;
    if (uncachedImages > 0) parts.push(`远程图片需网络 ${uncachedImages} 张`);
    if (slide.remoteVideos > 0) {
      parts.push(`远程视频/在线媒体 ${slide.remoteVideos} 处`);
    }
    if (slide.errors.length > 0) parts.push(`错误 ${slide.errors.length} 项`);
    if (parts.length === 0) {
      parts.push(slide.status === 'error' ? '存在错误' : '需要网络');
    }
    lines.push(
      `第 ${slide.slideIndex + 1} 页${slide.hidden ? '（隐藏页）' : ''}：${parts.join('、')}`,
    );
  }
  if (affected.length > 12) {
    lines.push(`其余 ${affected.length - 12} 页请查看设置中的离线检查。`);
  }
  return lines;
}

function confirmContinueWithOfflineDependencies(
  preflight: PreflightSummary,
  actionLabel: string,
): boolean {
  if (preflight.offlineStatus === 'ready') return true;
  const lines = describeOfflineDependencies(preflight);
  if (lines.length === 0) return true;
  return window.confirm(
    `离线检查：当前还不能标为“可离线使用”。\n\n${lines.join('\n')}\n\n继续${actionLabel}时仍会保留“需要网络/有错误”状态；未缓存的远程图片以占位或用户显式允许的在线加载处理。是否继续？`,
  );
}

function exportAssetsFromRemoteLibrary(
  items: ReadonlyArray<CachedRemoteResource>,
): AssetEntry[] {
  return items.map((item) => ({
    path: `remote/${item.sha256.slice(0, 12)}-${item.fileName}`,
    name: item.fileName,
    kind: 'image' as const,
    url: item.blobUrl,
    file: new File([item.blob], item.fileName, { type: item.contentType }),
    mediaInfo: item.mediaInfo,
    handle: null,
  }));
}

interface PendingWorkspaceChoice {
  scan: WorkspaceScan;
  recentId?: string;
  notice?: string;
}

interface ToastItem {
  id: number;
  message: string;
  tone: 'info' | 'success' | 'error';
}

type DropHandle = PickedFileHandle | PickedDirectoryHandle;

interface DragItemWithHandle extends DataTransferItem {
  getAsFileSystemHandle?: () => Promise<DropHandle | null>;
}

interface PendingDsthemeImport {
  report: DsthemeReport;
  existingThemeId: string | null;
  existingThemeName: string | null;
}

interface ExportJob {
  id: number;
  kind: 'html' | 'print';
  deck: Deck;
  slides: Slide[];
  theme: DeckTheme;
  assets: AssetEntry[];
  fileName: string;
  baseWidth: number;
  baseHeight: number;
}

type ExportPhase = 'idle' | 'preparing' | 'building' | 'printing';

interface OfflineJobState extends OfflineJobProgress {
  id: number;
  results: RemoteImagePreparationResult[];
}

interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

const EMPTY_DECK_MEDIA_REFERENCES: DeckMediaReferences = {
  remoteMedia: [],
  localPdf: [],
};

const EMPTY_PREFLIGHT: PreflightSummary = {
  localMissing: 0,
  remoteImages: 0,
  remoteVideos: 0,
  otherWarnings: 0,
  assets: 0,
  remoteImagesTotal: 0,
  remoteImagesCached: 0,
  remoteImagesFailed: 0,
  remoteCacheBytes: 0,
  remoteCacheError: null,
  offlineStatus: 'ready',
  remoteResources: [],
  slides: [],
  pdfAssets: [],
};

function isAbortError(error: unknown): boolean {
  return error instanceof DOMException && error.name === 'AbortError';
}

function isPermissionError(error: unknown): boolean {
  return (
    error instanceof DOMException &&
    (error.name === 'NotAllowedError' || error.name === 'SecurityError')
  );
}

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function parseDocumentOfflineOverrides(
  value: unknown,
): Record<string, DocumentOfflineOverrides> {
  if (!isPlainRecord(value)) return {};
  const result: Record<string, DocumentOfflineOverrides> = {};
  let count = 0;
  for (const [key, entry] of Object.entries(value)) {
    if (count >= 200) break;
    if (!key || !isPlainRecord(entry)) continue;
    const next: DocumentOfflineOverrides = {};
    if (typeof entry.allowRemoteImages === 'boolean') {
      next.allowRemoteImages = entry.allowRemoteImages;
    }
    if (typeof entry.autoOfflinePrepare === 'boolean') {
      next.autoOfflinePrepare = entry.autoOfflinePrepare;
    }
    if (Object.keys(next).length === 0) continue;
    result[key] = next;
    count += 1;
  }
  return result;
}

function readStoredSettings(): StoredSettings {
  try {
    if (typeof localStorage === 'undefined') return {};
    const raw = localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as StoredSettings;
    return {
      allowRemoteImages: typeof parsed.allowRemoteImages === 'boolean' ? parsed.allowRemoteImages : false,
      autoOfflinePrepare:
        typeof parsed.autoOfflinePrepare === 'boolean' ? parsed.autoOfflinePrepare : false,
      allowDeepAutoscale:
        typeof parsed.allowDeepAutoscale === 'boolean' ? parsed.allowDeepAutoscale : false,
      autoPresenter: typeof parsed.autoPresenter === 'boolean' ? parsed.autoPresenter : true,
      documentOfflineOverrides: parseDocumentOfflineOverrides(
        parsed.documentOfflineOverrides,
      ),
      drawerTab: parsed.drawerTab === 'theme' || parsed.drawerTab === 'settings' ? parsed.drawerTab : undefined,
    };
  } catch {
    return {};
  }
}

function storeSettings(next: StoredSettings): void {
  try {
    if (typeof localStorage === 'undefined') return;
    localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // App preferences are best-effort; file viewing stays usable.
  }
}

function resolvedFromChoice(choice: ThemeChoice): ResolvedTheme {
  if (choice.kind === 'builtin') {
    return {
      theme: choice.entry.theme,
      kind: 'builtin',
      builtin: choice.entry,
      label: choice.entry.theme.name,
    };
  }
  return {
    theme: choice.theme,
    kind: 'custom',
    custom: choice.theme,
    label: choice.theme.name,
  };
}

function sourceThemeDisplayName(name: string | undefined, swatch: number | undefined): string {
  const trimmed = name?.trim();
  if (!trimmed) return '默认主题';
  return swatch ? `${trimmed}, ${swatch}` : trimmed;
}

function draftIsDirty(draft: ThemeDraft | null): boolean {
  if (!draft) return false;
  if (draft.mode === 'create') return true;
  return JSON.stringify(draft.theme) !== JSON.stringify(draft.baselineTheme);
}

function draftErrorsFor(
  draft: ThemeDraft | null,
  customThemes: DeckTheme[],
): ThemeValidationError[] {
  if (!draft) return [];
  const parsed = validateThemeObject(draft.theme);
  const errors = parsed.ok ? [] : [...parsed.errors];
  if (!isThemeNameAvailable(draft.theme.name, customThemes, {
    allowExistingCustomId: draft.originalId ?? undefined,
  })) {
    errors.push({
      path: 'name',
      message: '主题名与内置主题、映射名或其他自定义主题冲突。',
    });
  }
  if (draft.originalId && draft.theme.id !== draft.originalId) {
    errors.push({ path: 'id', message: '编辑现有主题时不能修改 id。' });
  }
  return errors;
}

function describeError(error: unknown): string {
  if (error instanceof DOMException) {
    if (error.name === 'NotFoundError') return '文件不可访问，可能已被移动或删除。';
    if (error.name === 'NotAllowedError') return '读取权限已丢失或尚未授予。';
    if (error.name === 'SecurityError') return '浏览器安全策略阻止了读取该文件。';
  }
  return error instanceof Error ? error.message : '未知错误';
}

function extensionIsMarkdown(name: string): boolean {
  return /\.(?:md|markdown|mdown|mkd)$/i.test(name);
}

function shortSyncNotice(
  error: string | null,
  hasHandle: boolean,
  sourceKind: SourceKind | null,
  permissionNotice: string | null,
): SyncNotice | null {
  if (!sourceKind || sourceKind === 'sample') return null;
  if (permissionNotice) return { tone: 'error', text: permissionNotice };
  if (error) return { tone: 'error', text: '无法读取文件' };
  if (!hasHandle) return { tone: 'warning', text: '自动刷新不可用' };
  return null;
}

function formatSourceTheme(deck: Deck): string {
  return sourceThemeDisplayName(deck.settings.themeName, deck.settings.themeSwatch);
}

function safeThemeFileName(name: string): string {
  return `${name.replace(/[\\/:*?"<>|\u0000-\u001f]/g, '_').replace(/^\.+$/, '_').trim() || 'theme'}.theme.json`;
}

function assetWithPdfReadFailure(asset: AssetEntry): AssetEntry {
  return {
    ...asset,
    url: '',
    mediaInfo: undefined,
    exportFile: undefined,
    exportFileName: undefined,
    pdf: undefined,
    pdfError: {
      code: 'PDF_READ_FAILED',
      message: '无法读取 PDF 文件；文件可能已被移动、删除或失去读取权限。',
    },
  };
}

export default function App() {
  const initialSettings = useMemo(readStoredSettings, []);
  const [loadedDoc, setLoadedDoc] = useState<LoadedDocument | null>(null);
  const [viewMode, setViewMode] = useState<ViewMode>('grid');
  const [currentSlideIndex, setCurrentSlideIndex] = useState(0);
  const [aux, setAux] = useState<AuxPanel>(null);
  const [drawerTab, setDrawerTab] = useState<DrawerTab>(initialSettings.drawerTab ?? 'settings');
  const [reportRequested, setReportRequested] = useState(0);
  const [customThemes, setCustomThemes] = useState<DeckTheme[]>(() => loadCustomThemes().themes);
  const [provenanceRecords, setProvenanceRecords] = useState<DsthemeProvenanceRecord[]>(() =>
    loadDsthemeProvenance(),
  );
  const [dsthemePending, setDsthemePending] = useState<PendingDsthemeImport | null>(null);
  const [themeOverride, setThemeOverride] = useState<ThemeChoice | null>(null);
  const [themeDraft, setThemeDraft] = useState<ThemeDraft | null>(null);
  const [themeCodeOpen, setThemeCodeOpen] = useState(false);
  const [themeSourceNotice, setThemeSourceNotice] = useState<string | null>(null);
  const [allowRemoteImages, setAllowRemoteImages] = useState(
    initialSettings.allowRemoteImages ?? false,
  );
  const [autoOfflinePrepare, setAutoOfflinePrepare] = useState(
    initialSettings.autoOfflinePrepare ?? false,
  );
  const [allowDeepAutoscale, setAllowDeepAutoscale] = useState(
    initialSettings.allowDeepAutoscale ?? false,
  );
  const [autoPresenter, setAutoPresenter] = useState(initialSettings.autoPresenter ?? true);
  const [documentOfflineOverrides, setDocumentOfflineOverrides] = useState<
    Record<string, DocumentOfflineOverrides>
  >(() => initialSettings.documentOfflineOverrides ?? {});
  const [remoteFailures, setRemoteFailures] = useState<Record<string, string>>({});
  const [offlineJob, setOfflineJob] = useState<OfflineJobState | null>(null);
  const [syncError, setSyncError] = useState<string | null>(null);
  const syncErrorKindRef = useRef<'read' | 'parse' | null>(null);
  const [documentPermissions, setDocumentPermissions] =
    useState<DocumentPermissionSnapshot>({
      fileHandle: null,
      dirHandle: null,
      file: 'unsupported',
      directory: 'unsupported',
    });
  const loadedDocRef = useRef<LoadedDocument | null>(loadedDoc);
  const assetUrlsRef = useRef<Set<string>>(new Set());
  const [lastSyncedAt, setLastSyncedAt] = useState<number | null>(null);
  const [reloading, setReloading] = useState(false);
  const [slideWarnings, setSlideWarnings] = useState<SlideRenderWarning[]>([]);
  const [isPresenting, setIsPresenting] = useState(false);
  const [presentIndex, setPresentIndex] = useState(0);
  const [presentBuildStep, setPresentBuildStep] = useState(0);
  const [exportJob, setExportJob] = useState<ExportJob | null>(null);
  const [exportPhase, setExportPhase] = useState<ExportPhase>('idle');
  const [exportReadyCount, setExportReadyCount] = useState(0);
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [recentWorkspaces, setRecentWorkspaces] = useState<RecentWorkspace[]>([]);
  const [recentPermissions, setRecentPermissions] = useState<
    Record<string, ReadPermissionState>
  >({});
  const [pendingWorkspace, setPendingWorkspace] = useState<PendingWorkspaceChoice | null>(
    null,
  );
  const [clearingLocalData, setClearingLocalData] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const folderInputRef = useRef<HTMLInputElement | null>(null);
  const toastSeqRef = useRef(0);
  const dragDepthRef = useRef(0);
  const presenterWindowRef = useRef<Window | null>(null);
  const presentationScreenPlanRef = useRef<PresentationScreenPlan | null>(null);
  const screenSwapInProgressRef = useRef(false);
  const fullscreenWasActiveRef = useRef(false);
  const fullscreenExitIntentAtRef = useRef(0);
  const presentationStartedAtRef = useRef(0);
  const presentationWriteErrorRef = useRef(false);
  const lastPresentationCommandRef = useRef<string | null>(null);
  const previousSourceThemeRef = useRef<{ key: string; label: string } | null>(null);
  const auxTriggerRef = useRef<HTMLElement | null>(null);
  const previousAuxRef = useRef<AuxPanel>(null);
  const exportReadySetRef = useRef<Set<number>>(new Set());
  const exportSeqRef = useRef(0);
  const exportFinalizeRef = useRef<number | null>(null);
  const viewModeBeforePresentRef = useRef<ViewMode>('grid');
  const remoteFailuresRef = useRef<Record<string, string>>({});
  const offlineAbortRef = useRef<AbortController | null>(null);
  const offlineRunningRef = useRef(false);
  const offlineSeqRef = useRef(0);

  const remoteLibrary = useRemoteResourceLibrary();

  const capabilities = useMemo(
    () => ({
      fileSystemAccess: supportsFileSystemAccess(),
      directoryAccess: supportsDirectoryAccess(),
      serviceWorker: typeof navigator !== 'undefined' && 'serviceWorker' in navigator,
    }),
    [],
  );

  const deck = useMemo(
    () => (loadedDoc ? parseDeck(loadedDoc.source) : null),
    [loadedDoc?.source],
  );
  const slides = deck?.slides ?? [];
  const visible = useMemo(() => (deck ? visibleSlides(deck) : []), [deck]);
  const deckMediaReferences = useMemo<DeckMediaReferences>(
    () => (deck ? collectDeckMediaReferences(deck) : EMPTY_DECK_MEDIA_REFERENCES),
    [deck],
  );
  const remoteReferences = deckMediaReferences.remoteMedia;
  const localPdfReferences = deckMediaReferences.localPdf;
  const currentDocumentKey = documentSettingsKey(loadedDoc);
  const currentDocumentOfflineOverrides = currentDocumentKey
    ? documentOfflineOverrides[currentDocumentKey]
    : undefined;
  const effectiveAllowRemoteImages =
    currentDocumentOfflineOverrides?.allowRemoteImages ?? allowRemoteImages;
  const effectiveAutoOfflinePrepare =
    currentDocumentOfflineOverrides?.autoOfflinePrepare ?? autoOfflinePrepare;
  const currentSlideIndexClamped = Math.max(
    0,
    Math.min(currentSlideIndex, Math.max(0, slides.length - 1)),
  );
  const selectedSlide = slides[currentSlideIndexClamped];
  const currentVisibleIndex = useMemo(() => {
    if (!selectedSlide) return 0;
    if (selectedSlide.ordinal !== null) return Math.max(0, selectedSlide.ordinal - 1);
    const exact = visible.findIndex((slide) => slide.index === selectedSlide.index);
    if (exact >= 0) return exact;
    const next = visible.find((slide) => slide.index > selectedSlide.index);
    if (next) return visible.findIndex((slide) => slide.index === next.index);
    return Math.max(0, visible.length - 1);
  }, [selectedSlide, visible]);

  const presentIndexSafe = Math.max(0, Math.min(presentIndex, Math.max(0, visible.length - 1)));
  const presentSlide = visible[presentIndexSafe];
  const prefetchSlides = useMemo<Slide[]>(() => {
    if (!deck) return [];
    if (isPresenting) {
      return [visible[presentIndexSafe - 1], visible[presentIndexSafe + 1]].filter(
        (slide): slide is Slide => Boolean(slide),
      );
    }
    if (viewMode === 'single') {
      return [
        slides[currentSlideIndexClamped - 1],
        slides[currentSlideIndexClamped + 1],
      ].filter((slide): slide is Slide => Boolean(slide));
    }
    return [];
  }, [
    deck,
    isPresenting,
    visible,
    presentIndexSafe,
    viewMode,
    slides,
    currentSlideIndexClamped,
  ]);
  const presentBuildTotal = useMemo(() => {
    if (!deck || !presentSlide) return 0;
    return getSlideBuildStepCount(
      presentSlide.renderBody ?? presentSlide.body,
      presentSlide.settings.builds ?? deck.settings.builds,
      presentSlide.settings.buildLists ?? deck.settings.buildLists,
    );
  }, [deck, presentSlide]);

  const localAssetResolver = useMemo(
    () => createAssetResolver(loadedDoc?.assets ?? [], loadedDoc?.assetBaseDir ?? ''),
    [loadedDoc?.assets, loadedDoc?.assetBaseDir],
  );
  const localMediaInfoResolver = useMemo(
    () =>
      createAssetMediaInfoResolver(
        loadedDoc?.assets ?? [],
        loadedDoc?.assetBaseDir ?? '',
      ),
    [loadedDoc?.assets, loadedDoc?.assetBaseDir],
  );
  const localPdfErrorResolver = useMemo(
    () =>
      createAssetPdfErrorResolver(
        loadedDoc?.assets ?? [],
        loadedDoc?.assetBaseDir ?? '',
      ),
    [loadedDoc?.assets, loadedDoc?.assetBaseDir],
  );
  const preflightPdfAssets = useMemo<PreflightPdfReport[]>(() => {
    if (localPdfReferences.length === 0) return [];
    const lookup = createAssetEntryResolver(
      loadedDoc?.assets ?? [],
      loadedDoc?.assetBaseDir ?? '',
    );
    const reports = new Map<string, PreflightPdfReport>();
    for (const reference of localPdfReferences) {
      const asset = lookup(reference.source);
      if (asset?.kind === 'pdf') {
        if (reports.has(asset.path)) continue;
        const failure = asset.pdfError;
        const pageCount = failure?.pageCount ?? asset.pdf?.pageCount;
        reports.set(asset.path, {
          path: asset.path,
          name: asset.name,
          status: failure ? 'failed' : 'ready',
          ...(pageCount !== undefined ? { pageCount } : {}),
          ...(failure ? { error: failure.message } : {}),
        });
      } else {
        const path = normalizeAssetPath(reference.source) ?? reference.source;
        if (reports.has(path)) continue;
        reports.set(path, {
          path,
          name: baseNameOf(path),
          status: asset ? 'failed' : 'missing',
          error: asset ? '该资源不是 PDF 文件' : '找不到本地 PDF 文件',
        });
      }
    }
    return Array.from(reports.values());
  }, [loadedDoc?.assetBaseDir, loadedDoc?.assets, localPdfReferences]);
  const assetResolver = useMemo(() => {
    const cached = remoteLibrary.byUrl;
    return (src: string): string | undefined => {
      if (isRemoteMediaSource(src)) {
        const url = normalizeRemoteMediaUrl(src);
        return url ? cached.get(url)?.blobUrl : undefined;
      }
      return localAssetResolver(src);
    };
  }, [localAssetResolver, remoteLibrary.byUrl]);
  const mediaInfoResolver = useMemo(() => {
    const cached = remoteLibrary.byUrl;
    return (src: string) => {
      if (isRemoteMediaSource(src)) {
        const url = normalizeRemoteMediaUrl(src);
        return url ? cached.get(url)?.mediaInfo : undefined;
      }
      return localMediaInfoResolver(src);
    };
  }, [localMediaInfoResolver, remoteLibrary.byUrl]);
  const renderEnv = useMemo<RenderEnv>(
    () => ({
      resolveAsset: assetResolver,
      resolveMediaInfo: mediaInfoResolver,
      resolveMediaFailure: localPdfErrorResolver,
      remoteImagesAllowed: effectiveAllowRemoteImages,
      allowDeepAutoscale,
    }),
    [
      assetResolver,
      localPdfErrorResolver,
      mediaInfoResolver,
      effectiveAllowRemoteImages,
      allowDeepAutoscale,
    ],
  );
  const exportRenderEnv = useMemo<RenderEnv>(
    () => ({
      resolveAsset: assetResolver,
      resolveMediaInfo: mediaInfoResolver,
      resolveMediaFailure: localPdfErrorResolver,
      remoteImagesAllowed: false,
      allowDeepAutoscale,
    }),
    [assetResolver, localPdfErrorResolver, mediaInfoResolver, allowDeepAutoscale],
  );

  const sourceResolved = useMemo(
    () =>
      deck
        ? resolveTheme(deck.settings.themeName, deck.settings.themeSwatch, customThemes)
        : null,
    [deck, customThemes],
  );
  const overrideResolved = useMemo<ResolvedTheme | null>(() => {
    if (!themeOverride) return null;
    if (themeOverride.kind === 'builtin') return resolvedFromChoice(themeOverride);
    const current = customThemes.find((theme) => theme.id === themeOverride.theme.id);
    return current ? resolvedFromChoice({ kind: 'custom', theme: current }) : null;
  }, [themeOverride, customThemes]);

  const baseEffectiveResolved = overrideResolved ?? sourceResolved;
  const draftValidation = useMemo(
    () => (themeDraft ? validateThemeObject(themeDraft.theme) : null),
    [themeDraft],
  );
  const previewDraftTheme = themeDraft
    ? draftValidation?.ok
      ? themeDraft.theme
      : themeDraft.baselineTheme
    : null;
  const effectiveResolved = useMemo<ResolvedTheme | null>(() => {
    if (themeDraft && previewDraftTheme) {
      return {
        theme: previewDraftTheme,
        kind: 'custom',
        custom: previewDraftTheme,
        label: previewDraftTheme.name,
      };
    }
    return baseEffectiveResolved;
  }, [themeDraft, previewDraftTheme, baseEffectiveResolved]);
  const effectiveTheme = effectiveResolved?.theme ?? null;
  const draftErrors = useMemo(
    () => draftErrorsFor(themeDraft, customThemes),
    [themeDraft, customThemes],
  );
  const themeDraftDirty = useMemo(() => draftIsDirty(themeDraft), [themeDraft]);
  const hasPreview = themeOverride !== null;
  const hasPreviewForDrawer =
    hasPreview ||
    themeDraftDirty ||
    (themeDraft !== null &&
      sourceResolved !== null &&
      effectiveResolved !== null &&
      effectiveResolved.theme.id !== sourceResolved.theme.id);

  const activeVisibleSlides = visible;
  const baseDimensions = getAspectRatioDimensions(
    deck?.settings.aspectRatio ?? DEFAULT_ASPECT_RATIO,
  );
  const canPlay = visible.length > 0;

  const suggestNewName = useCallback(
    (theme: DeckTheme): string => {
      const base = theme.name.trim() || 'theme';
      let candidate = `${base} 副本`;
      let index = 2;
      const names = new Set([
        ...customThemes.map((item) => item.name.toLowerCase()),
      ]);
      while (names.has(candidate.toLowerCase())) {
        candidate = `${base} 副本 ${index}`;
        index += 1;
      }
      return candidate;
    },
    [customThemes],
  );

  const pushToast = useCallback(
    (message: string, tone: ToastItem['tone'] = 'info') => {
      const id = (toastSeqRef.current += 1);
      setToasts((previous) => [...previous, { id, message, tone }]);
      window.setTimeout(() => {
        setToasts((previous) => previous.filter((toast) => toast.id !== id));
      }, 4200);
    },
    [],
  );

  const handleWakeLockUnavailable = useCallback(
    (reason: 'unsupported' | 'request-failed'): void => {
      pushToast(
        reason === 'unsupported'
          ? '当前浏览器不支持保持屏幕唤醒；放映期间系统仍可能自动息屏。'
          : '无法保持屏幕唤醒（可能受省电或系统策略限制）；放映期间系统仍可能自动息屏。',
        'info',
      );
    },
    [pushToast],
  );

  useScreenWakeLock(isPresenting, handleWakeLockUnavailable);

  // Asset URLs belong to the current document. Revoke only URLs that are no
  // longer present so a single-file refresh can keep other assets untouched.
  useEffect(() => {
    const currentUrls = new Set(
      (loadedDoc?.assets ?? []).map((asset) => asset.url).filter(Boolean),
    );
    for (const url of assetUrlsRef.current) {
      if (!currentUrls.has(url)) URL.revokeObjectURL(url);
    }
    assetUrlsRef.current = currentUrls;
  }, [loadedDoc?.assets]);

  useEffect(() => {
    return () => {
      for (const url of assetUrlsRef.current) URL.revokeObjectURL(url);
      assetUrlsRef.current = new Set();
    };
  }, []);

  useEffect(() => {
    loadedDocRef.current = loadedDoc;
  }, [loadedDoc]);

  const refreshDocumentPermissions = useCallback(async (): Promise<void> => {
    const current = loadedDocRef.current;
    const fileHandle = current?.fileHandle ?? null;
    const dirHandle = current?.dirHandle ?? null;
    const [file, directory] = await Promise.all([
      fileHandle
        ? queryReadPermission(fileHandle)
        : Promise.resolve<ReadPermissionState>('unsupported'),
      dirHandle
        ? queryReadPermission(dirHandle)
        : Promise.resolve<ReadPermissionState>('unsupported'),
    ]);
    if (
      loadedDocRef.current?.fileHandle !== fileHandle ||
      loadedDocRef.current?.dirHandle !== dirHandle
    ) {
      return;
    }
    setDocumentPermissions({ fileHandle, dirHandle, file, directory });
  }, []);

  // Permission queries never prompt. Re-check on document changes, focus and
  // visibility return so an automatic browser revocation is surfaced before the
  // user tries to open another workspace or waits for a failed folder picker.
  useEffect(() => {
    void refreshDocumentPermissions();
    const onFocus = (): void => {
      void refreshDocumentPermissions();
    };
    const onVisibility = (): void => {
      if (!document.hidden) void refreshDocumentPermissions();
    };
    window.addEventListener('focus', onFocus);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.removeEventListener('focus', onFocus);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [
    loadedDoc?.fileHandle,
    loadedDoc?.dirHandle,
    refreshDocumentPermissions,
  ]);

  const sourcePermission: ReadPermissionState | 'unknown' = !loadedDoc?.fileHandle
    ? 'unsupported'
    : documentPermissions.fileHandle === loadedDoc.fileHandle
      ? documentPermissions.file
      : 'unknown';
  const directoryPermission: ReadPermissionState | 'unknown' = !loadedDoc?.dirHandle
    ? 'unsupported'
    : documentPermissions.dirHandle === loadedDoc.dirHandle
      ? documentPermissions.directory
      : 'unknown';
  const sourcePermissionLost =
    sourcePermission === 'prompt' || sourcePermission === 'denied';
  const directoryPermissionLost =
    directoryPermission === 'prompt' || directoryPermission === 'denied';
  const needsReauthorization = sourcePermissionLost || directoryPermissionLost;
  const permissionNotice = sourcePermissionLost
    ? '读取权限已丢失'
    : directoryPermissionLost
      ? '文件夹权限已丢失'
      : null;

  const recentWorkspaceItems = useMemo(
    () =>
      recentWorkspaces.map((entry) => ({
        id: entry.id,
        name: entry.name,
        lastDocumentName: entry.lastDocumentName,
        needsReauthorization:
          recentPermissions[entry.id] === 'prompt' ||
          recentPermissions[entry.id] === 'denied',
      })),
    [recentWorkspaces, recentPermissions],
  );

  useEffect(() => {
    if (!deck) return;
    setCurrentSlideIndex((index) => Math.max(0, Math.min(index, deck.slides.length - 1)));
  }, [deck]);

  useEffect(() => {
    const endSession = (): void => {
      markPresentationEnded();
      const presenter = presenterWindowRef.current;
      presenterWindowRef.current = null;
      if (presenter && !presenter.closed) {
        try {
          presenter.close();
        } catch {
          // The presenter window closes itself when it receives the ended snapshot.
        }
      }
    };
    window.addEventListener('pagehide', endSession);
    return () => {
      window.removeEventListener('pagehide', endSession);
      endSession();
    };
  }, []);

  useEffect(() => {
    const handler = (event: BeforeInstallPromptEvent): void => {
      event.preventDefault();
      setInstallPrompt(event);
    };
    window.addEventListener('beforeinstallprompt', handler as EventListener);
    return () => window.removeEventListener('beforeinstallprompt', handler as EventListener);
  }, []);

  useEffect(() => {
    storeSettings({
      allowRemoteImages,
      autoOfflinePrepare,
      allowDeepAutoscale,
      autoPresenter,
      documentOfflineOverrides,
      drawerTab,
    });
  }, [
    allowRemoteImages,
    autoOfflinePrepare,
    allowDeepAutoscale,
    autoPresenter,
    documentOfflineOverrides,
    drawerTab,
  ]);

  useEffect(() => {
    remoteFailuresRef.current = remoteFailures;
  }, [remoteFailures]);

  useEffect(() => {
    let cancelled = false;
    void loadRecentWorkspaces()
      .then((entries) => {
        if (!cancelled) setRecentWorkspaces(entries);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, []);

  // Recent workspaces are only directory handles. A no-prompt query keeps the
  // list honest about entries that need an explicit reauthorization click.
  useEffect(() => {
    if (recentWorkspaces.length === 0) {
      setRecentPermissions({});
      return;
    }
    let cancelled = false;
    const entries = recentWorkspaces;
    const queryAll = (): void => {
      void Promise.all(
        entries.map(
          async (entry) =>
            [entry.id, await queryReadPermission(entry.dirHandle)] as const,
        ),
      )
        .then((results) => {
          if (cancelled) return;
          const next: Record<string, ReadPermissionState> = {};
          for (const [id, state] of results) next[id] = state;
          setRecentPermissions(next);
        })
        .catch(() => undefined);
    };
    const onFocus = (): void => queryAll();
    const onVisibility = (): void => {
      if (!document.hidden) queryAll();
    };
    queryAll();
    window.addEventListener('focus', onFocus);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      cancelled = true;
      window.removeEventListener('focus', onFocus);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [recentWorkspaces]);

  // Keep the active workspace's recent-list permission state in sync with the
  // current directory handle query.
  useEffect(() => {
    const workspaceId = loadedDoc?.workspace?.id;
    if (!workspaceId || directoryPermission === 'unknown') return;
    setRecentPermissions((previous) =>
      previous[workspaceId] === directoryPermission
        ? previous
        : { ...previous, [workspaceId]: directoryPermission },
    );
  }, [loadedDoc?.workspace?.id, directoryPermission]);

  useEffect(() => {
    if (!folderInputRef.current) return;
    folderInputRef.current.setAttribute('webkitdirectory', '');
  }, []);

  const fontRuntime = useFontRuntime();
  const inlineFontFallback = useMemo(
    () =>
      effectiveTheme
        ? themeTextFallbackStack(effectiveTheme, fontRuntime)
        : '',
    [effectiveTheme, fontRuntime],
  );
  const resolveFontStack = useMemo(
    () =>
      effectiveTheme
        ? (family: string) =>
            resolveInlineLocalFontStack(
              family,
              fontRuntime,
              inlineFontFallback,
            )
        : undefined,
    [effectiveTheme, fontRuntime, inlineFontFallback],
  );

  const analyzeWarnings = useCallback(
    async (currentDeck: Deck, cancel: () => boolean): Promise<SlideRenderWarning[]> => {
      const collected: SlideRenderWarning[] = [];
      for (let index = 0; index < currentDeck.slides.length; index += 1) {
        if (cancel()) return [];
        const slide = currentDeck.slides[index];
        try {
          const warnings = analyzeSlide(slide, {
            resolveAsset: assetResolver,
            resolveMediaInfo: mediaInfoResolver,
            resolveMediaFailure: localPdfErrorResolver,
            resolveFontStack,
            remoteImagesAllowed: false,
            globalBackgroundImage: currentDeck.settings.backgroundImage,
            footnoteDefinitions: currentDeck.footnoteDefinitions,
            footnoteNumbers: currentDeck.footnoteNumbers,
            footnoteSlideId: footnoteSlidePrefix(slide),
            anchorTargets: currentDeck.anchorTargets,
          });
          for (const warning of warnings) {
            collected.push({ ...warning, slideIndex: slide.index });
          }
        } catch (error) {
          collected.push({
            code: 'ANALYSIS_ERROR',
            message: `无法分析此页的渲染提示：${describeError(error)}`,
            slideIndex: slide.index,
          });
        }
        if (index % 6 === 5) {
          await new Promise<void>((resolve) => window.setTimeout(resolve, 0));
        }
      }
      return collected;
    },
    [assetResolver, localPdfErrorResolver, mediaInfoResolver, resolveFontStack],
  );

  useEffect(() => {
    if (!deck) {
      setSlideWarnings([]);
      return;
    }
    let cancelled = false;
    const timeout = window.setTimeout(() => {
      void analyzeWarnings(deck, () => cancelled)
        .then((warnings) => {
          if (!cancelled) setSlideWarnings(warnings);
        })
        .catch(() => undefined);
    }, 120);
    return () => {
      cancelled = true;
      window.clearTimeout(timeout);
    };
  }, [deck, analyzeWarnings]);

  const fontFallbackIssues = useMemo<ViewerIssue[]>(() => {
    if (!effectiveTheme) return [];
    return localFontFallbackWarnings(effectiveTheme, fontRuntime).map(
      (message): ViewerIssue => ({
        code: 'LOCAL_FONT_FALLBACK',
        message,
        severity: 'warning',
        origin: 'runtime',
      }),
    );
  }, [effectiveTheme, fontRuntime]);
  const issues = useMemo<ViewerIssue[]>(() => {
    if (!deck) return [];
    return [
      ...collectIssues(
        deck,
        slideWarnings,
        sourceResolved?.warning,
        themeSourceNotice,
        effectiveAllowRemoteImages,
      ),
      ...fontFallbackIssues,
    ];
  }, [
    deck,
    slideWarnings,
    sourceResolved?.warning,
    themeSourceNotice,
    effectiveAllowRemoteImages,
    fontFallbackIssues,
  ]);

  const localDataSummary = useMemo(
    () => ({
      customThemes: customThemes.length,
      provenanceRecords: provenanceRecords.length,
      importedFonts: fontRuntime.importedFonts.length,
      systemFonts: fontRuntime.systemFonts.length,
      recentWorkspaces: recentWorkspaces.length,
      remoteResources: remoteLibrary.items.length,
      remoteCacheBytes: remoteLibrary.totalBytes,
    }),
    [
      customThemes.length,
      fontRuntime.importedFonts.length,
      fontRuntime.systemFonts.length,
      provenanceRecords.length,
      recentWorkspaces.length,
      remoteLibrary.items.length,
      remoteLibrary.totalBytes,
    ],
  );

  const makePreflight = useCallback(
    (
      items: ReadonlyArray<CachedRemoteResource>,
      failures: Readonly<Record<string, string>>,
      cacheError: string | null,
    ): PreflightSummary => {
      if (!deck) return EMPTY_PREFLIGHT;
      const cachedImages = new Map(
        items.map((item) => [
          item.url,
          { size: item.size, fetchedAt: item.fetchedAt },
        ]),
      );
      return buildPreflightSummary({
        deck,
        slideWarnings,
        assetCount: loadedDoc?.assets.length ?? 0,
        remoteReferences,
        cachedImages,
        failures: new Map(Object.entries(failures)),
        cacheError,
        pdfAssets: preflightPdfAssets,
      });
    },
    [
      deck,
      loadedDoc?.assets.length,
      preflightPdfAssets,
      remoteReferences,
      slideWarnings,
    ],
  );
  const preflight = useMemo<PreflightSummary>(
    () => makePreflight(remoteLibrary.items, remoteFailures, remoteLibrary.error),
    [makePreflight, remoteFailures, remoteLibrary.error, remoteLibrary.items],
  );

  const uncachedRemoteImageUrls = useMemo(
    () =>
      remoteReferences
        .filter(
          (reference) =>
            reference.kind === 'image' && !remoteLibrary.byUrl.has(reference.url),
        )
        .map((reference) => reference.url),
    [remoteLibrary.byUrl, remoteReferences],
  );
  const workspaceDocuments = useMemo(
    () =>
      loadedDoc?.workspace
        ? loadedDoc.workspace.documents.map((document) => ({
            path: document.path,
            name: document.name,
            active: document.path === loadedDoc.workspace?.activePath,
          }))
        : [],
    [loadedDoc],
  );
  const showAssociateFolder = Boolean(
    loadedDoc &&
      (loadedDoc.sourceKind === 'file' || loadedDoc.sourceKind === 'input-file') &&
      !loadedDoc.workspace &&
      preflight.localMissing > 0,
  );

  const hasAutoRefresh =
    Boolean(loadedDoc?.fileHandle) && loadedDoc?.sourceKind !== 'sample';
  const syncNotice = useMemo(
    () =>
      shortSyncNotice(
        syncError,
        hasAutoRefresh,
        loadedDoc?.sourceKind ?? null,
        permissionNotice,
      ),
    [syncError, hasAutoRefresh, loadedDoc?.sourceKind, permissionNotice],
  );

  const sourceThemeSignature = deck
    ? `${formatSourceTheme(deck)}|${deck.settings.themeName ?? ''}|${deck.settings.themeSwatch ?? ''}`
    : null;

  useEffect(() => {
    if (!deck) {
      previousSourceThemeRef.current = null;
      setThemeSourceNotice(null);
      return;
    }
    const current = {
      key: sourceThemeSignature ?? '',
      label: formatSourceTheme(deck),
    };
    const previous = previousSourceThemeRef.current;
    previousSourceThemeRef.current = current;
    if (!previous) return;
    if (previous.key === current.key) return;
    if (themeOverride || themeDraft) {
      const message = `源文件主题已从“${previous.label}”变为“${current.label}”；当前仍显示预览主题。可在主题面板中恢复源主题。`;
      setThemeSourceNotice(message);
      pushToast('源主题已变化；当前仍保留预览主题。', 'info');
    } else {
      setThemeSourceNotice(null);
    }
  }, [deck, sourceThemeSignature, themeOverride, themeDraft, pushToast]);

  const openThemeDraftForCustom = useCallback(
    (theme: DeckTheme): void => {
      setThemeDraft({
        theme: cloneTheme(theme),
        baselineTheme: cloneTheme(theme),
        originalId: theme.id,
        originalName: theme.name,
        mode: 'edit',
      });
    },
    [],
  );

  // Whenever the Theme tab shows a custom theme and there is no edit session,
  // create one. This keeps the visual form and the live preview on one model.
  useEffect(() => {
    if (!deck || aux !== 'drawer' || drawerTab !== 'theme' || themeDraft || themeCodeOpen) {
      return;
    }
    const custom =
      baseEffectiveResolved?.kind === 'custom' ? baseEffectiveResolved.custom : null;
    if (custom) openThemeDraftForCustom(custom);
  }, [aux, drawerTab, themeDraft, themeCodeOpen, baseEffectiveResolved, deck, openThemeDraftForCustom]);

  const clearDraft = useCallback((): void => {
    setThemeDraft(null);
    setThemeCodeOpen(false);
  }, []);

  const confirmDiscardDraft = useCallback((): boolean => {
    if (!themeDraftDirty) return true;
    return window.confirm('当前有未保存的主题修改。放弃这些修改并继续？');
  }, [themeDraftDirty]);

  const rememberAuxTrigger = useCallback((): void => {
    const active = document.activeElement;
    if (!(active instanceof HTMLElement)) return;
    if (active === document.body || active === document.documentElement) return;
    // If a transition starts from inside another auxiliary panel/modal, keep
    // the original topbar/page trigger so focus can return to a live control.
    if (active.closest('[data-aux-root], .dp-file-menu, .modal-backdrop')) return;
    auxTriggerRef.current = active;
  }, []);

  const closeAux = useCallback((): void => {
    if (aux === 'drawer') {
      if (!confirmDiscardDraft()) return;
      clearDraft();
    }
    if (aux === 'theme-tray') setAux(null);
    else setAux(null);
  }, [aux, clearDraft, confirmDiscardDraft]);

  const switchAux = useCallback(
    (next: AuxPanel): void => {
      if (aux === 'drawer' && next !== 'drawer') {
        if (!confirmDiscardDraft()) return;
        clearDraft();
      }
      if (next !== null) rememberAuxTrigger();
      setAux(next);
    },
    [aux, clearDraft, confirmDiscardDraft, rememberAuxTrigger],
  );

  // Return keyboard focus to the control that opened an auxiliary panel, with
  // a topbar fallback when that control no longer exists.
  useEffect(() => {
    const previous = previousAuxRef.current;
    previousAuxRef.current = aux;
    if (aux !== null || previous === null) return;
    const trigger = auxTriggerRef.current;
    auxTriggerRef.current = null;
    if (trigger?.isConnected && !trigger.hasAttribute('disabled')) {
      trigger.focus({ preventScroll: true });
      return;
    }
    const label =
      previous === 'theme-tray'
        ? '主题'
        : previous === 'export'
          ? '导出'
          : previous === 'drawer'
            ? '设置与主题编辑'
            : previous === 'file-menu'
              ? '文档菜单'
              : null;
    if (!label) return;
    document
      .querySelector<HTMLElement>(`[aria-label="${label}"]`)
      ?.focus({ preventScroll: true });
  }, [aux]);

  const clearSourceThemeNotice = useCallback((): void => {
    setThemeSourceNotice(null);
  }, []);

  const restoreSourceTheme = useCallback((): void => {
    if (!confirmDiscardDraft()) return;
    clearDraft();
    setThemeOverride(null);
    clearSourceThemeNotice();
  }, [clearDraft, clearSourceThemeNotice, confirmDiscardDraft]);

  const commitDocument = useCallback(
    (next: LoadedDocument, announce = true): void => {
      setLoadedDoc(next);
      setThemeOverride(null);
      setThemeDraft(null);
      setThemeCodeOpen(false);
      setThemeSourceNotice(null);
      setAux(null);
      setViewMode('grid');
      setCurrentSlideIndex(0);
      setLastSyncedAt(Date.now());
      setSyncError(null);
      syncErrorKindRef.current = null;
      setSlideWarnings([]);
      setThemeCodeOpen(false);
      if (announce) {
        pushToast(
          next.sourceKind === 'sample'
            ? `已打开内置示例：${next.fileName}`
            : `已打开：${next.fileName}`,
          'success',
        );
      }
    },
    [pushToast],
  );

  const prepareForDocumentChange = useCallback((): boolean => {
    if (isPresenting) return false;
    if (aux === 'drawer' && themeDraftDirty) {
      if (!window.confirm('当前有未保存的主题修改。放弃这些修改并打开其他演示？')) {
        return false;
      }
    }
    clearDraft();
    setAux(null);
    setThemeCodeOpen(false);
    return true;
  }, [aux, clearDraft, isPresenting, themeDraftDirty]);

  const persistRecentEntries = useCallback(
    async (entries: RecentWorkspace[]): Promise<void> => {
      setRecentWorkspaces(entries);
      // Test doubles and non-persistable handles stay session-only. Real
      // FileSystemDirectoryHandle instances support isSameEntry and are stored
      // in IndexedDB, including across reloads.
      if (!entries.every((entry) => typeof entry.dirHandle.isSameEntry === 'function')) {
        return;
      }
      try {
        await saveRecentWorkspaces(entries);
      } catch {
        // The workspace remains usable in this session even if the browser
        // refuses to persist its directory handle.
      }
    },
    [],
  );

  const rememberWorkspace = useCallback(
    async (
      scan: WorkspaceScan,
      activeEntry: WorkspaceDocumentEntry,
      existingId?: string,
    ): Promise<string | null> => {
      if (!scan.dirHandle) return null;
      let id = existingId;
      if (!id) {
        for (const entry of recentWorkspaces) {
          if (
            typeof scan.dirHandle.isSameEntry === 'function' &&
            typeof entry.dirHandle.isSameEntry === 'function'
          ) {
            try {
              if (await scan.dirHandle.isSameEntry(entry.dirHandle)) {
                id = entry.id;
                break;
              }
            } catch {
              // A stale or revoked handle simply stops matching.
            }
          }
        }
      }
      if (!id) id = newWorkspaceId();
      const record: RecentWorkspace = {
        id,
        name: scan.rootName,
        dirHandle: scan.dirHandle,
        lastDocumentPath: activeEntry.path,
        lastDocumentName: activeEntry.name,
        documentCount: scan.documents.length,
        lastOpenedAt: Date.now(),
      };
      const next = [record, ...recentWorkspaces.filter((entry) => entry.id !== id)]
        .sort((a, b) => b.lastOpenedAt - a.lastOpenedAt)
        .slice(0, 12);
      await persistRecentEntries(next);
      return id;
    },
    [persistRecentEntries, recentWorkspaces],
  );

  const openWorkspaceDocument = useCallback(
    async (
      scan: WorkspaceScan,
      entry: WorkspaceDocumentEntry,
      options: { recentId?: string } = {},
    ): Promise<void> => {
      const document = await readWorkspaceDocument(entry);
      parseDeck(document.source);
      const workspaceId = await rememberWorkspace(scan, entry, options.recentId);
      const next: LoadedDocument = {
        source: document.source,
        fileName: entry.name,
        sourceKind: scan.sourceKind,
        fileHandle: document.fileHandle,
        dirHandle: scan.dirHandle,
        assets: scan.assets,
        assetBaseDir: '',
        filePath: entry.path,
        lastModified: document.lastModified,
        fileSize: document.fileSize,
        workspace: {
          id: workspaceId,
          rootName: scan.rootName,
          dirHandle: scan.dirHandle,
          documents: scan.documents,
          activePath: entry.path,
          sourceKind: scan.sourceKind,
        },
      };
      commitDocument(next);
    },
    [commitDocument, rememberWorkspace],
  );

  const openWorkspaceOrChoose = useCallback(
    async (
      scan: WorkspaceScan,
      options: { preferredPath?: string; recentId?: string; notice?: string } = {},
    ): Promise<void> => {
      const preferred = options.preferredPath
        ? scan.documents.find((entry) => entry.path === options.preferredPath)
        : undefined;
      if (preferred) {
        try {
          await openWorkspaceDocument(scan, preferred, { recentId: options.recentId });
        } catch (error) {
          revokeAssets(scan.assets);
          throw error;
        }
        return;
      }
      if (scan.documents.length > 1) {
        setPendingWorkspace({
          scan,
          recentId: options.recentId,
          notice: options.notice,
        });
        setAux(null);
        return;
      }
      const first = scan.documents[0];
      if (!first) {
        revokeAssets(scan.assets);
        throw new Error('工作区顶层没有可打开的 Markdown 文档。');
      }
      if (options.notice) {
        pushToast(options.notice, 'info');
      }
      try {
        await openWorkspaceDocument(scan, first, { recentId: options.recentId });
      } catch (error) {
        revokeAssets(scan.assets);
        throw error;
      }
    },
    [openWorkspaceDocument, pushToast],
  );

  const handleChoosePendingWorkspace = useCallback(
    async (entry: WorkspaceDocumentEntry): Promise<void> => {
      const pending = pendingWorkspace;
      if (!pending) return;
      setPendingWorkspace(null);
      try {
        await openWorkspaceDocument(pending.scan, entry, {
          recentId: pending.recentId,
        });
      } catch (error) {
        revokeAssets(pending.scan.assets);
        pushToast(`无法打开工作区文档：${describeError(error)}`, 'error');
      }
    },
    [openWorkspaceDocument, pendingWorkspace, pushToast],
  );

  const handleCancelPendingWorkspace = useCallback((): void => {
    if (pendingWorkspace) {
      revokeAssets(pendingWorkspace.scan.assets);
    }
    setPendingWorkspace(null);
  }, [pendingWorkspace]);

  const handleSelectWorkspaceDocument = useCallback(
    async (path: string): Promise<void> => {
      if (!loadedDoc?.workspace) return;
      if (isPresenting || exportJob || themeCodeOpen || dsthemePending) return;
      const workspace = loadedDoc.workspace;
      if (workspace.activePath === path) {
        setAux(null);
        return;
      }
      const entry = workspace.documents.find((item) => item.path === path);
      if (!entry) return;
      try {
        const document = await readWorkspaceDocument(entry);
        parseDeck(document.source);
        setLoadedDoc((current) =>
          current
            ? {
                ...current,
                source: document.source,
                fileName: document.fileName,
                sourceKind: workspace.sourceKind,
                fileHandle: document.fileHandle,
                filePath: entry.path,
                lastModified: document.lastModified,
                fileSize: document.fileSize,
                workspace: { ...workspace, activePath: entry.path },
              }
            : current,
        );
        setViewMode('grid');
        setCurrentSlideIndex(0);
        setSyncError(null);
        syncErrorKindRef.current = null;
        setLastSyncedAt(Date.now());
        setThemeSourceNotice(null);
        previousSourceThemeRef.current = null;
        setAux(null);
        if (workspace.id) {
          await rememberWorkspace(
            {
              rootName: workspace.rootName,
              dirHandle: workspace.dirHandle,
              sourceKind: workspace.sourceKind,
              documents: workspace.documents,
              assets: loadedDoc.assets,
            },
            entry,
            workspace.id,
          );
        }
        pushToast(`已切换到：${entry.name}`, 'info');
      } catch (error) {
        pushToast(`无法切换文档：${describeError(error)}`, 'error');
      }
    },
    [
      dsthemePending,
      exportJob,
      isPresenting,
      loadedDoc,
      pushToast,
      rememberWorkspace,
      themeCodeOpen,
    ],
  );

  const handleOpenRecentWorkspace = useCallback(
    async (id: string): Promise<void> => {
      const recent = recentWorkspaces.find((entry) => entry.id === id);
      if (!recent) return;
      if (!prepareForDocumentChange()) return;
      try {
        // Directory permission is requested before scanning. Calling it here,
        // as the first await inside the click, keeps the browser's transient
        // user activation alive for the permission prompt.
        const directoryPermission = await requestReadPermission(recent.dirHandle);
        setRecentPermissions((previous) => ({
          ...previous,
          [recent.id]: directoryPermission,
        }));
        if (
          directoryPermission !== 'granted' &&
          directoryPermission !== 'unsupported'
        ) {
          throw new Error('未获得该文件夹的读取权限。');
        }
        const scan = await scanDirectoryWorkspace(recent.dirHandle);
        const preferred = scan.documents.find(
          (entry) => entry.path === recent.lastDocumentPath,
        );
        if (preferred) {
          try {
            await openWorkspaceDocument(scan, preferred, { recentId: recent.id });
          } catch (error) {
            revokeAssets(scan.assets);
            throw error;
          }
          return;
        }
        const notice = `上次打开的“${recent.lastDocumentName}”不在顶层文档中；请重新选择。`;
        await openWorkspaceOrChoose(scan, {
          recentId: recent.id,
          notice,
        });
      } catch (error) {
        const message = isAbortError(error)
          ? '未完成重新授权或已取消。'
          : describeError(error);
        pushToast(`无法打开最近工作区：${message}`, 'error');
        void queryReadPermission(recent.dirHandle).then((state) => {
          setRecentPermissions((previous) => ({
            ...previous,
            [recent.id]: state,
          }));
        });
      }
    },
    [
      openWorkspaceDocument,
      openWorkspaceOrChoose,
      prepareForDocumentChange,
      pushToast,
      recentWorkspaces,
    ],
  );

  const handleRemoveRecentWorkspace = useCallback(
    async (id: string): Promise<void> => {
      const next = recentWorkspaces.filter((entry) => entry.id !== id);
      await persistRecentEntries(next);
      setLoadedDoc((current) =>
        current?.workspace?.id === id
          ? { ...current, workspace: { ...current.workspace, id: null } }
          : current,
      );
    },
    [persistRecentEntries, recentWorkspaces],
  );

  const handleAssociateFolder = useCallback(async (): Promise<void> => {
    if (
      !loadedDoc ||
      (loadedDoc.sourceKind !== 'file' && loadedDoc.sourceKind !== 'input-file')
    ) {
      return;
    }
    if (isPresenting || exportJob || themeCodeOpen || dsthemePending) return;
    if (!capabilities.directoryAccess) {
      pushToast(
        '当前浏览器不支持选择文件夹；请使用“打开文件夹”流程或改用 Chrome、Edge、Chromium 或 Vivaldi。',
        'info',
      );
      return;
    }
    if (
      loadedDoc.sourceKind !== 'file' ||
      !loadedDoc.fileHandle ||
      typeof loadedDoc.fileHandle.isSameEntry !== 'function'
    ) {
      pushToast(
        '当前运行方式无法用文件句柄可靠校验目录归属；请使用“打开文件夹”选择包含该文档的目录。',
        'info',
      );
      return;
    }
    try {
      const picked = await pickWorkspaceFolder();
      if (!picked) return;
      const currentHandle = loadedDoc.fileHandle;
      let matched: WorkspaceDocumentEntry | undefined;
      if (typeof currentHandle.isSameEntry === 'function') {
        for (const entry of picked.scan.documents) {
          if (!entry.handle || typeof entry.handle.isSameEntry !== 'function') continue;
          try {
            if (await currentHandle.isSameEntry(entry.handle)) {
              matched = entry;
              break;
            }
          } catch {
            // Continue checking the remaining top-level entries.
          }
        }
      }
      if (!matched) {
        revokeAssets(picked.scan.assets);
        pushToast(
          '所选文件夹不包含当前 Markdown 的顶层文件；没有建立关联。请选择该文件直接所在的文件夹。',
          'error',
        );
        return;
      }
      const workspaceId = await rememberWorkspace(picked.scan, matched);
      const workspace: LoadedWorkspace = {
        id: workspaceId,
        rootName: picked.scan.rootName,
        dirHandle: picked.scan.dirHandle,
        documents: picked.scan.documents,
        activePath: matched.path,
        sourceKind: 'folder',
      };
      setLoadedDoc((current) =>
        current
          ? {
              ...current,
              sourceKind: 'folder',
              dirHandle: picked.scan.dirHandle,
              assets: picked.scan.assets,
              assetBaseDir: '',
              filePath: matched.path,
              workspace,
            }
          : current,
      );
      setAux(null);
      setLastSyncedAt(Date.now());
      setSyncError(null);
      syncErrorKindRef.current = null;
      pushToast(
        `已关联文件夹“${picked.scan.rootName}”；可在文档菜单切换顶层 Markdown。`,
        'success',
      );
    } catch (error) {
      const message = isAbortError(error)
        ? '未完成文件夹授权。'
        : describeError(error);
      pushToast(`无法关联文件夹：${message}`, 'error');
    }
  }, [
    capabilities.directoryAccess,
    dsthemePending,
    exportJob,
    isPresenting,
    loadedDoc,
    pushToast,
    rememberWorkspace,
    themeCodeOpen,
  ]);

  const handleOpenFile = useCallback(async (): Promise<void> => {
    if (!prepareForDocumentChange()) return;
    if (!capabilities.fileSystemAccess) {
      fileInputRef.current?.click();
      return;
    }
    try {
      const opened = await pickMarkdownFile();
      if (!opened) return;
      const next: LoadedDocument = {
        source: opened.source,
        fileName: opened.fileName,
        sourceKind: 'file',
        fileHandle: opened.fileHandle,
        dirHandle: null,
        assets: opened.assets,
        assetBaseDir: '',
        filePath: '',
        lastModified: opened.lastModified,
        fileSize: opened.fileSize,
      };
      parseDeck(next.source);
      commitDocument(next);
    } catch (error) {
      const message = isAbortError(error)
        ? '未完成打开操作。'
        : describeError(error);
      pushToast(`无法打开文件：${message}`, 'error');
    }
  }, [capabilities.fileSystemAccess, commitDocument, prepareForDocumentChange, pushToast]);

  const handleOpenFolder = useCallback(async (): Promise<void> => {
    if (!prepareForDocumentChange()) return;
    if (!capabilities.directoryAccess) {
      folderInputRef.current?.click();
      return;
    }
    try {
      const picked = await pickWorkspaceFolder();
      if (!picked) return;
      await openWorkspaceOrChoose(picked.scan);
    } catch (error) {
      const message = isAbortError(error)
        ? '未完成打开操作。'
        : describeError(error);
      pushToast(`无法打开文件夹：${message}`, 'error');
    }
  }, [
    capabilities.directoryAccess,
    openWorkspaceOrChoose,
    prepareForDocumentChange,
    pushToast,
  ]);

  const handleOpenSample = useCallback(async (): Promise<void> => {
    if (!prepareForDocumentChange()) return;
    let scan: WorkspaceScan | null = null;
    try {
      scan = await loadBundledExampleWorkspace();
      const entry = scan.documents.find(
        (document) => document.name === BUNDLED_EXAMPLE_DEFAULT_FILE,
      );
      if (!entry) throw new Error('内置示例缺少快速开始文档。');
      await openWorkspaceDocument(scan, entry);
    } catch (error) {
      if (scan) revokeAssets(scan.assets);
      pushToast(`无法打开内置示例：${describeError(error)}`, 'error');
    }
  }, [openWorkspaceDocument, prepareForDocumentChange, pushToast]);

  const handleFileInputChange = useCallback(
    async (event: ChangeEvent<HTMLInputElement>): Promise<void> => {
      const file = event.target.files?.[0];
      event.target.value = '';
      if (!file) return;
      if (!extensionIsMarkdown(file.name)) {
        pushToast('请选择 Markdown 文件（.md / .markdown / .mdown / .mkd）。', 'error');
        return;
      }
      if (!prepareForDocumentChange()) return;
      try {
        const opened = await openMarkdownFromInput(file);
        const next: LoadedDocument = {
          source: opened.source,
          fileName: opened.fileName,
          sourceKind: 'input-file',
          fileHandle: null,
          dirHandle: null,
          assets: [],
          assetBaseDir: '',
          filePath: '',
          lastModified: opened.lastModified,
          fileSize: opened.fileSize,
        };
        parseDeck(next.source);
        commitDocument(next);
      } catch (error) {
        pushToast(`无法读取文件：${describeError(error)}`, 'error');
      }
    },
    [commitDocument, prepareForDocumentChange, pushToast],
  );

  const handleFolderInputChange = useCallback(
    async (event: ChangeEvent<HTMLInputElement>): Promise<void> => {
      const files = Array.from(event.target.files ?? []);
      event.target.value = '';
      if (files.length === 0) return;
      if (!prepareForDocumentChange()) return;
      try {
        const scan = await scanFileListWorkspace(files);
        await openWorkspaceOrChoose(scan);
      } catch (error) {
        pushToast(`无法读取文件夹：${describeError(error)}`, 'error');
      }
    },
    [openWorkspaceOrChoose, prepareForDocumentChange, pushToast],
  );

  const handleDragEnter = useCallback((event: DragEvent<HTMLDivElement>): void => {
    if (isPresenting || exportJob || themeCodeOpen || dsthemePending) return;
    if (!Array.from(event.dataTransfer.types).includes('Files')) return;
    dragDepthRef.current += 1;
    setIsDragging(true);
  }, [dsthemePending, exportJob, isPresenting, themeCodeOpen]);

  const handleDragOver = useCallback((event: DragEvent<HTMLDivElement>): void => {
    if (isPresenting || exportJob || themeCodeOpen || dsthemePending) return;
    if (!Array.from(event.dataTransfer.types).includes('Files')) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = 'copy';
    setIsDragging(true);
  }, [dsthemePending, exportJob, isPresenting, themeCodeOpen]);

  const handleDragLeave = useCallback((event: DragEvent<HTMLDivElement>): void => {
    if (isPresenting || exportJob || themeCodeOpen || dsthemePending) return;
    if (!Array.from(event.dataTransfer.types).includes('Files')) return;
    dragDepthRef.current = Math.max(0, dragDepthRef.current - 1);
    if (dragDepthRef.current === 0) setIsDragging(false);
  }, [dsthemePending, exportJob, isPresenting, themeCodeOpen]);

  const handleDrop = useCallback(
    async (event: DragEvent<HTMLDivElement>): Promise<void> => {
      dragDepthRef.current = 0;
      setIsDragging(false);
      if (isPresenting || exportJob || themeCodeOpen || dsthemePending) return;
      if (!Array.from(event.dataTransfer.types).includes('Files')) return;
      event.preventDefault();

      const items = Array.from(event.dataTransfer.items ?? []).filter(
        (item) => item.kind === 'file',
      );
      const fallbackFiles = Array.from(event.dataTransfer.files ?? []);
      const handlePromises = items.map((item) => {
        const extended = item as DragItemWithHandle;
        if (typeof extended.getAsFileSystemHandle !== 'function') {
          return Promise.resolve(null);
        }
        return Promise.resolve(extended.getAsFileSystemHandle())
          .then((handle) => handle ?? null)
          .catch(() => null);
      });
      const handles = (await Promise.all(handlePromises)).filter(
        (handle): handle is DropHandle =>
          handle !== null &&
          (handle.kind === 'file' || handle.kind === 'directory'),
      );
      const directory = handles.find(
        (handle): handle is PickedDirectoryHandle => handle.kind === 'directory',
      );
      const fileHandles = handles.filter(
        (handle): handle is PickedFileHandle => handle.kind === 'file',
      );
      if (directory) {
        if (!prepareForDocumentChange()) return;
        try {
          const scan = await scanDirectoryWorkspace(directory);
          await openWorkspaceOrChoose(scan);
        } catch (error) {
          pushToast(`无法读取拖入的文件夹：${describeError(error)}`, 'error');
        }
        return;
      }
      if (fileHandles.length === 1 && extensionIsMarkdown(fileHandles[0].name)) {
        if (!prepareForDocumentChange()) return;
        try {
          const opened = await openDeckFromFileHandle(fileHandles[0]);
          const next: LoadedDocument = {
            source: opened.source,
            fileName: opened.fileName,
            sourceKind: 'file',
            fileHandle: opened.fileHandle,
            dirHandle: null,
            assets: opened.assets,
            assetBaseDir: '',
            filePath: '',
            lastModified: opened.lastModified,
            fileSize: opened.fileSize,
          };
          parseDeck(next.source);
          commitDocument(next);
        } catch (error) {
          pushToast(`无法读取拖入的文件：${describeError(error)}`, 'error');
        }
        return;
      }
      if (fallbackFiles.length === 0) {
        pushToast('没有找到可读取的 Markdown 文件或文件夹。', 'error');
        return;
      }
      if (!prepareForDocumentChange()) return;
      try {
        if (
          fallbackFiles.length === 1 &&
          extensionIsMarkdown(fallbackFiles[0].name)
        ) {
          const opened = await openMarkdownFromInput(fallbackFiles[0]);
          const next: LoadedDocument = {
            source: opened.source,
            fileName: opened.fileName,
            sourceKind: 'input-file',
            fileHandle: null,
            dirHandle: null,
            assets: [],
            assetBaseDir: '',
            filePath: '',
            lastModified: opened.lastModified,
            fileSize: opened.fileSize,
          };
          parseDeck(next.source);
          commitDocument(next);
          return;
        }
        const scan = await scanFileListWorkspace(fallbackFiles);
        await openWorkspaceOrChoose(scan);
      } catch (error) {
        pushToast(`无法读取拖入的内容：${describeError(error)}`, 'error');
      }
    },
    [
      commitDocument,
      dsthemePending,
      exportJob,
      isPresenting,
      openWorkspaceOrChoose,
      prepareForDocumentChange,
      pushToast,
      themeCodeOpen,
    ],
  );

  const handleReload = useCallback(async (): Promise<void> => {
    if (!loadedDoc || reloading) return;
    if (loadedDoc.sourceKind === 'sample') {
      setReloading(true);
      try {
        const reloadPath = loadedDoc.workspace?.activePath ?? loadedDoc.filePath;
        const scan = await loadBundledExampleWorkspace();
        const entry =
          scan.documents.find((document) => document.path === reloadPath) ??
          scan.documents.find(
            (document) => document.name === BUNDLED_EXAMPLE_DEFAULT_FILE,
          );
        if (!entry) throw new Error('内置示例缺少当前文档。');
        await openWorkspaceDocument(scan, entry);
        pushToast('已重新载入内置示例。', 'success');
      } catch (error) {
        pushToast(`重新载入内置示例失败：${describeError(error)}`, 'error');
      } finally {
        setReloading(false);
      }
      return;
    }
    if (!loadedDoc.fileHandle) {
      if (loadedDoc.sourceKind === 'input-folder') folderInputRef.current?.click();
      else fileInputRef.current?.click();
      return;
    }
    setReloading(true);
    try {
      const fileHandle = loadedDoc.fileHandle;
      const dirHandle = loadedDoc.dirHandle;
      // Start both permission requests synchronously inside the click's task.
      // A query-first chain can consume transient activation before Chromium
      // receives the actual request, which is especially visible after a fast
      // relaunch or after idle permission revocation.
      const [filePermission, directoryPermission] = await Promise.all([
        requestReadPermission(fileHandle),
        dirHandle
          ? requestReadPermission(dirHandle)
          : Promise.resolve<ReadPermissionState>('unsupported'),
      ]);
      setDocumentPermissions({
        fileHandle,
        dirHandle,
        file: filePermission,
        directory: directoryPermission,
      });
      const workspaceId = loadedDoc.workspace?.id;
      if (workspaceId) {
        setRecentPermissions((previous) => ({
          ...previous,
          [workspaceId]: directoryPermission,
        }));
      }
      if (filePermission !== 'granted' && filePermission !== 'unsupported') {
        throw new Error('未获得文件读取权限。');
      }
      if (
        dirHandle &&
        directoryPermission !== 'granted' &&
        directoryPermission !== 'unsupported'
      ) {
        throw new Error('未获得文件夹读取权限，无法刷新工作区资源。');
      }
      const file = await fileHandle.getFile();
      const text = await file.text();
      parseDeck(text);
      let nextAssets = loadedDoc.assets;
      if (dirHandle && loadedDoc.assets.length > 0) {
        nextAssets = await refreshAssetFiles(loadedDoc.assets);
      }
      setLoadedDoc((current) =>
        current
          ? {
              ...current,
              source: text,
              lastModified: file.lastModified,
              fileSize: file.size,
              assets: nextAssets,
            }
          : current,
      );
      setLastSyncedAt(Date.now());
      setSyncError(null);
      syncErrorKindRef.current = null;
      pushToast('已重新载入文件。', 'success');
    } catch (error) {
      const message = isAbortError(error)
        ? '未完成读取授权。'
        : describeError(error);
      setSyncError(message);
      syncErrorKindRef.current = 'read';
      void refreshDocumentPermissions();
      pushToast(`重新载入失败：${message}`, 'error');
    } finally {
      setReloading(false);
    }
  }, [
    loadedDoc,
    openWorkspaceDocument,
    pushToast,
    refreshDocumentPermissions,
    reloading,
  ]);

  // Read-only polling for the Markdown file handle. The current document and
  // all preview state remain intact when a read or parse fails.
  useEffect(() => {
    if (!loadedDoc?.fileHandle || loadedDoc.sourceKind === 'sample') return;
    // Wait for the first non-prompting query, and do not keep polling a handle
    // the browser has already reported as unauthorized.
    if (sourcePermission !== 'granted' && sourcePermission !== 'unsupported') {
      return;
    }
    const handle = loadedDoc.fileHandle;
    const watcher = watchMarkdownFile(
      handle,
      {
        onUpdate: ({ text, lastModified, size }) => {
          try {
            parseDeck(text);
            setLoadedDoc((current) =>
              current
                ? {
                    ...current,
                    source: text,
                    lastModified,
                    fileSize: size,
                  }
                : current,
            );
            setLastSyncedAt(Date.now());
            setSyncError(null);
            syncErrorKindRef.current = null;
          } catch (error) {
            setSyncError(`重新解析失败：${describeError(error)}`);
            syncErrorKindRef.current = 'parse';
          }
        },
        onError: (error) => {
          if (isPermissionError(error)) {
            // Re-read the permission state without prompting. The effect then
            // stops polling until the user explicitly reauthorizes.
            void refreshDocumentPermissions();
          }
          setSyncError(describeError(error));
          syncErrorKindRef.current = 'read';
        },
        onRecovered: () => {
          if (syncErrorKindRef.current === 'read') {
            setSyncError(null);
            syncErrorKindRef.current = null;
          }
        },
      },
      {
        intervalMs: 300,
        initial: {
          text: loadedDoc.source,
          lastModified: loadedDoc.lastModified,
          size: loadedDoc.fileSize,
        },
      },
    );
    return () => watcher.stop();
  }, [
    loadedDoc?.fileHandle,
    loadedDoc?.sourceKind,
    sourcePermission,
    refreshDocumentPermissions,
  ]);

  // Read-only polling for PDF source handles. A stable metadata check avoids
  // rendering a half-written save; only the changed PDF is re-read/re-rendered
  // and the current slide/scroll selection is left intact. Browsers without
  // file handles use the existing manual reload path instead.
  useEffect(() => {
    if (directoryPermissionLost) return;
    const pdfAssets = (loadedDoc?.assets ?? []).filter(
      (asset) => asset.kind === 'pdf' && asset.handle,
    );
    if (pdfAssets.length === 0) return;
    let stopped = false;
    let checking = false;
    const forceNext = new Set(
      pdfAssets
        .filter((asset) => asset.pdfError?.code === 'PDF_READ_FAILED')
        .map((asset) => asset.path),
    );

    const markReadFailure = (asset: AssetEntry): void => {
      if (asset.pdfError?.code === 'PDF_READ_FAILED') return;
      const current = loadedDocRef.current;
      if (!current?.assets.some((item) => item.path === asset.path)) return;
      setLoadedDoc((previous) =>
        previous
          ? {
              ...previous,
              assets: previous.assets.map((item) =>
                item.path === asset.path
                  ? assetWithPdfReadFailure(item)
                  : item,
              ),
            }
          : previous,
      );
    };

    const replaceAsset = (path: string, replacement: AssetEntry): boolean => {
      const current = loadedDocRef.current;
      if (!current?.assets.some((item) => item.path === path)) return false;
      setLoadedDoc((previous) => {
        if (!previous) return previous;
        const index = previous.assets.findIndex((item) => item.path === path);
        if (index === -1) return previous;
        const nextAssets = previous.assets.slice();
        nextAssets[index] = replacement;
        return { ...previous, assets: nextAssets };
      });
      return true;
    };

    const check = async (): Promise<void> => {
      if (stopped || checking || document.hidden) return;
      checking = true;
      try {
        for (const asset of pdfAssets) {
          if (stopped) return;
          const handle = asset.handle;
          if (!handle) continue;
          let first: File;
          try {
            first = await handle.getFile();
          } catch {
            if (stopped) return;
            forceNext.add(asset.path);
            markReadFailure(asset);
            // The asset list change will restart the watcher; stop this pass.
            return;
          }
          if (stopped) return;
          const metadataSame =
            first.lastModified === asset.file.lastModified &&
            first.size === asset.file.size;
          if (metadataSame && !forceNext.has(asset.path)) continue;

          await new Promise<void>((resolve) => window.setTimeout(resolve, 80));
          if (stopped) return;
          let second: File;
          try {
            second = await handle.getFile();
          } catch {
            if (stopped) return;
            forceNext.add(asset.path);
            markReadFailure(asset);
            return;
          }
          if (
            second.lastModified !== first.lastModified ||
            second.size !== first.size
          ) {
            continue;
          }

          const latest = loadedDocRef.current?.assets.find(
            (item) => item.path === asset.path,
          );
          if (!latest || latest.kind !== 'pdf') continue;

          let refreshed: AssetEntry;
          try {
            refreshed = await refreshAssetFromFile(latest, second);
          } catch {
            refreshed = assetWithPdfReadFailure(latest);
          }
          if (stopped) {
            revokeAssets([refreshed]);
            return;
          }
          if (!replaceAsset(asset.path, refreshed)) {
            revokeAssets([refreshed]);
            continue;
          }
          forceNext.delete(asset.path);
          // One asset update per pass; the assets effect restarts the watcher
          // immediately and picks up any other pending changes.
          return;
        }
      } finally {
        checking = false;
      }
    };

    const timer = window.setInterval(() => {
      void check();
    }, 1000);
    const onVisibility = (): void => {
      if (!document.hidden) void check();
    };
    const onFocus = (): void => {
      void check();
    };
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('focus', onFocus);
    void check();

    return () => {
      stopped = true;
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('focus', onFocus);
    };
  }, [loadedDoc?.assets, directoryPermissionLost]);

  useEffect(() => {
    const baseTitle =
      deck?.settings.title?.trim() ||
      loadedDoc?.fileName ||
      'Decklide';
    document.title = isPresenting
      ? `${baseTitle} · 放映 — Decklide`
      : loadedDoc
        ? `${baseTitle} — Decklide`
        : 'Decklide — 只读幻灯片查看器';
  }, [deck?.settings.title, loadedDoc, isPresenting]);

  useEffect(() => {
    if (isPresenting) return;
    const handler = (event: KeyboardEvent): void => {
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      if (themeCodeOpen || exportJob || dsthemePending) return;
      const target = event.target as HTMLElement | null;

      // Escape closes an open auxiliary panel even when one of its own buttons
      // holds focus. Modal/code editors were excluded above and handle their
      // own Escape.
      if (event.key === 'Escape') {
        if (aux !== null) {
          event.preventDefault();
          closeAux();
          return;
        }
        if (viewMode === 'single') {
          event.preventDefault();
          setViewMode('grid');
        }
        return;
      }

      const editing =
        target?.tagName === 'INPUT' ||
        target?.tagName === 'TEXTAREA' ||
        target?.tagName === 'SELECT' ||
        target?.tagName === 'VIDEO' ||
        target?.tagName === 'AUDIO' ||
        target?.isContentEditable ||
        Boolean(target?.closest('button, a, [role="dialog"], .dp-drawer, .dp-theme-tray, .dp-export-panel, .dp-file-menu'));
      if (editing) return;

      if (aux !== null) return;

      if (!deck || !loadedDoc) return;
      if (event.key === ' ' && !event.shiftKey) {
        event.preventDefault();
        setViewMode((mode) => (mode === 'grid' ? 'single' : 'grid'));
        return;
      }
      if (viewMode === 'single') {
        if (event.key === 'ArrowLeft' || event.key === 'PageUp') {
          event.preventDefault();
          setCurrentSlideIndex((index) => Math.max(0, index - 1));
        } else if (event.key === 'ArrowRight' || event.key === 'PageDown') {
          event.preventDefault();
          setCurrentSlideIndex((index) => Math.min(slides.length - 1, index + 1));
        } else if (event.key === 'Home') {
          event.preventDefault();
          setCurrentSlideIndex(0);
        } else if (event.key === 'End') {
          event.preventDefault();
          setCurrentSlideIndex(Math.max(0, slides.length - 1));
        }
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [aux, closeAux, deck, dsthemePending, loadedDoc, exportJob, isPresenting, slides.length, themeCodeOpen, viewMode]);

  useEffect(() => {
    if (!aux && !themeCodeOpen) return;
    const handler = (event: PointerEvent): void => {
      if (themeCodeOpen || dsthemePending) return;
      const target = event.target;
      if (!(target instanceof Element)) return;
      if (target.closest('[data-aux-root], .dp-topbar, .dp-toast-stack')) return;
      if (aux) closeAux();
    };
    document.addEventListener('pointerdown', handler, true);
    return () => document.removeEventListener('pointerdown', handler, true);
  }, [aux, closeAux, dsthemePending, themeCodeOpen]);

  const handleOpenThemeTray = useCallback((): void => {
    if (!deck) return;
    if (aux === 'theme-tray') {
      switchAux(null);
      return;
    }
    switchAux('theme-tray');
  }, [aux, deck, switchAux]);

  const handleOpenDrawer = useCallback((): void => {
    if (aux === 'drawer') {
      closeAux();
      return;
    }
    if (!deck) {
      setDrawerTab('settings');
    } else {
      setDrawerTab((tab) => tab ?? 'settings');
    }
    switchAux('drawer');
  }, [aux, closeAux, deck, switchAux]);

  const handleShowIssues = useCallback((): void => {
    if (!deck) return;
    if (aux === 'drawer') {
      setDrawerTab('settings');
      setReportRequested((value) => value + 1);
      return;
    }
    switchAux('drawer');
    setDrawerTab('settings');
    setReportRequested((value) => value + 1);
  }, [aux, deck, switchAux]);

  const handleOpenExport = useCallback((): void => {
    if (!deck) return;
    if (aux === 'export') {
      switchAux(null);
      return;
    }
    switchAux('export');
  }, [aux, deck, switchAux]);

  const handleToggleFileMenu = useCallback((): void => {
    switchAux(aux === 'file-menu' ? null : 'file-menu');
  }, [aux, switchAux]);

  const handleDrawerTabChange = useCallback(
    (tab: DrawerTab): void => {
      if (tab === 'theme' && !deck) return;
      setDrawerTab(tab);
    },
    [deck],
  );

  const handleShowHelp = useCallback((): void => {
    if (!deck) return;
    if (aux === 'drawer') {
      setDrawerTab('settings');
    } else {
      rememberAuxTrigger();
      setDrawerTab('settings');
      setAux('drawer');
    }
  }, [aux, deck, rememberAuxTrigger]);

  const handleSelectPreviewBuiltin = useCallback((entry: BuiltinThemeEntry): void => {
    setThemeOverride({ kind: 'builtin', entry });
  }, []);

  const handleSelectPreviewCustom = useCallback((theme: DeckTheme): void => {
    setThemeOverride({ kind: 'custom', theme });
  }, []);

  const handleRestoreSourceFromTray = useCallback((): void => {
    setThemeOverride(null);
    setThemeDraft(null);
    clearSourceThemeNotice();
  }, [clearSourceThemeNotice]);

  const handleOpenEditorFromTray = useCallback((): void => {
    rememberAuxTrigger();
    setDrawerTab('theme');
    setAux('drawer');
  }, [rememberAuxTrigger]);

  const handleThemeDraftChange = useCallback((theme: DeckTheme): void => {
    setThemeDraft((current) => (current ? { ...current, theme } : current));
  }, []);

  const persistCustomThemes = useCallback((themes: DeckTheme[]): boolean => {
    try {
      saveCustomThemes(themes);
      return true;
    } catch (error) {
      pushToast(`无法保存主题库：${describeError(error)}`, 'error');
      return false;
    }
  }, [pushToast]);

  const sourceUsesCustomName = useCallback(
    (name: string): boolean => {
      if (!deck) return false;
      return (deck.settings.themeName ?? '').trim().toLowerCase() === name.trim().toLowerCase();
    },
    [deck],
  );

  const saveThemeCandidate = useCallback(
    (candidate: DeckTheme, options: { asNew?: boolean; closeCode?: boolean } = {}): boolean => {
      if (!themeDraft) return false;
      const candidateErrors = draftErrorsFor(
        { ...themeDraft, theme: candidate },
        customThemes,
      );
      if (candidateErrors.length > 0) {
        pushToast(`无法保存主题：${candidateErrors[0].message}`, 'error');
        return false;
      }
      let original = themeDraft.originalId
        ? customThemes.find((theme) => theme.id === themeDraft.originalId)
        : undefined;
      if (themeDraft.mode === 'edit' && !original) {
        pushToast('要编辑的主题已不存在。', 'error');
        return false;
      }
      if (
        themeDraft.mode === 'edit' &&
        original &&
        candidate.name.trim().toLowerCase() !== original.name.trim().toLowerCase() &&
        sourceUsesCustomName(original.name)
      ) {
        if (
          !window.confirm(
            `源 Markdown 中的 theme: ${original.name} 不会被自动改写。重命名后，移除预览时源主题可能回退。仍要保存吗？`,
          )
        ) {
          return false;
        }
      }

      const isAsNew = options.asNew === true;
      const themeToSave = isAsNew
        ? duplicateTheme(candidate, customThemes)
        : cloneTheme(candidate);
      if (customThemes.some((theme) => theme.id === themeToSave.id)) {
        pushToast('生成的主题 ID 冲突，请重试。', 'error');
        return false;
      }
      const appendTheme = isAsNew || themeDraft.mode === 'create' || !original;
      const next = appendTheme
        ? [...customThemes, themeToSave]
        : customThemes.map((theme) =>
            theme.id === original.id ? themeToSave : theme,
          );
      if (!persistCustomThemes(next)) return false;
      setCustomThemes(next);
      if (options.asNew) {
        setThemeOverride(
          sourceUsesCustomName(themeToSave.name)
            ? null
            : { kind: 'custom', theme: themeToSave },
        );
        setThemeDraft({
          theme: cloneTheme(themeToSave),
          baselineTheme: cloneTheme(themeToSave),
          originalId: themeToSave.id,
          originalName: themeToSave.name,
          mode: 'edit',
        });
        setThemeCodeOpen(false);
        pushToast(`已另存为新主题：${themeToSave.name}`, 'success');
        return true;
      }
      setThemeOverride(
        sourceUsesCustomName(themeToSave.name)
          ? null
          : { kind: 'custom', theme: themeToSave },
      );
      setThemeDraft({
        theme: cloneTheme(themeToSave),
        baselineTheme: cloneTheme(themeToSave),
        originalId: themeToSave.id,
        originalName: themeToSave.name,
        mode: 'edit',
      });
      setThemeCodeOpen(false);
      pushToast(
        themeDraft.mode === 'create' ? `已保存自定义主题：${themeToSave.name}` : '主题已保存',
        'success',
      );
      return true;
    },
    [customThemes, persistCustomThemes, pushToast, sourceUsesCustomName, themeDraft],
  );

  const handleSaveTheme = useCallback((): void => {
    if (!themeDraft) return;
    saveThemeCandidate(themeDraft.theme);
  }, [saveThemeCandidate, themeDraft]);

  const handleSaveThemeAsNew = useCallback((): void => {
    if (!themeDraft) return;
    saveThemeCandidate(themeDraft.theme, { asNew: true });
  }, [saveThemeCandidate, themeDraft]);

  const handleDiscardDraft = useCallback((): void => {
    if (!themeDraft) return;
    if (themeDraft.mode === 'edit') {
      setThemeDraft((current) =>
        current
          ? {
              ...current,
              theme: cloneTheme(current.baselineTheme),
            }
          : current,
      );
      setThemeCodeOpen(false);
      return;
    }
    clearDraft();
  }, [clearDraft, themeDraft]);

  const handleCopyBuiltin = useCallback((): void => {
    const resolved = baseEffectiveResolved;
    if (!resolved?.builtin) return;
    const copy = copyBuiltinTheme(resolved.builtin, customThemes);
    setThemeDraft({
      theme: cloneTheme(copy),
      baselineTheme: cloneTheme(copy),
      originalId: null,
      originalName: null,
      mode: 'create',
    });
    setThemeCodeOpen(false);
  }, [baseEffectiveResolved, customThemes]);

  const handleBeginEditCustom = useCallback(
    (theme: DeckTheme): void => {
      if (!confirmDiscardDraft()) return;
      if (!themeOverride || themeOverride.kind !== 'custom' || themeOverride.theme.id !== theme.id) {
        setThemeOverride({ kind: 'custom', theme });
      }
      openThemeDraftForCustom(theme);
      setThemeCodeOpen(false);
    },
    [confirmDiscardDraft, openThemeDraftForCustom, themeOverride],
  );

  const handlePreviewCustom = useCallback(
    (theme: DeckTheme): void => {
      if (!confirmDiscardDraft()) return;
      setThemeOverride({ kind: 'custom', theme });
      clearSourceThemeNotice();
    },
    [clearSourceThemeNotice, confirmDiscardDraft],
  );

  const handleExportTheme = useCallback(
    (theme: DeckTheme): void => {
      downloadTextFile(
        safeThemeFileName(theme.name),
        JSON.stringify(theme, null, 2),
        'application/json;charset=utf-8',
      );
      pushToast('主题 JSON 已导出。', 'success');
    },
    [pushToast],
  );

  const handleDeleteTheme = useCallback(
    (theme: DeckTheme): void => {
      const sourceUses = sourceUsesCustomName(theme.name);
      const isBeingEdited = themeDraft?.originalId === theme.id;
      if (
        (sourceUses || isBeingEdited) &&
        !window.confirm(
          sourceUses
            ? `主题“${theme.name}”正在被当前文档引用。删除后源文件不会被修改，但主题会回退。确定删除吗？`
            : `主题“${theme.name}”正在编辑中。确定删除并放弃编辑吗？`,
        )
      ) {
        return;
      }
      if (themeDraft && themeDraftDirty && isBeingEdited) {
        if (!window.confirm('编辑中的主题还有未保存修改。确定删除吗？')) return;
      }
      const next = customThemes.filter((item) => item.id !== theme.id);
      if (!persistCustomThemes(next)) return;
      setCustomThemes(next);
      if (themeOverride?.kind === 'custom' && themeOverride.theme.id === theme.id) {
        setThemeOverride(null);
      }
      if (isBeingEdited) clearDraft();
      const nextProvenance = provenanceRecords.filter(
        (record) => record.ownThemeId !== theme.id,
      );
      try {
        saveDsthemeProvenance(nextProvenance);
        setProvenanceRecords(nextProvenance);
      } catch (error) {
        pushToast(`主题已删除，但导入溯源清理失败：${describeError(error)}`, 'error');
      }
      pushToast('已删除自定义主题。', 'info');
    },
    [
      clearDraft,
      customThemes,
      persistCustomThemes,
      provenanceRecords,
      pushToast,
      sourceUsesCustomName,
      themeDraft,
      themeDraftDirty,
      themeOverride,
    ],
  );

  const openDraftForImportedTheme = useCallback(
    (theme: DeckTheme, mode: 'create' | 'edit', original?: DeckTheme): void => {
      const nextTheme = cloneTheme(theme);
      if (!original && customThemes.some((item) => item.id === nextTheme.id)) {
        nextTheme.id = newThemeId();
      }
      setThemeOverride(
        mode === 'edit' && original
          ? { kind: 'custom', theme: original }
          : null,
      );
      rememberAuxTrigger();
      setDrawerTab('theme');
      setAux('drawer');
      setThemeDraft({
        theme: cloneTheme(nextTheme),
        baselineTheme: cloneTheme(original ?? nextTheme),
        originalId: mode === 'edit' && original ? original.id : null,
        originalName: mode === 'edit' && original ? original.name : null,
        mode,
      });
      setThemeCodeOpen(false);
      clearSourceThemeNotice();
    },
    [clearSourceThemeNotice, customThemes, rememberAuxTrigger],
  );

  const handleImportJsonFile = useCallback(
    async (file: File): Promise<void> => {
      if (file.size > THEME_JSON_MAX_BYTES) {
        pushToast(`主题 JSON 超过 ${THEME_JSON_MAX_BYTES / 1024} KiB 上限。`, 'error');
        return;
      }
      if (!confirmDiscardDraft()) return;
      clearDraft();
      try {
        const parsed = parseThemeJson(await file.text());
        if (!parsed.ok) {
          pushToast(
            `导入失败：${parsed.errors[0]?.path ?? ''} ${parsed.errors[0]?.message ?? '主题 JSON 无效'}`,
            'error',
          );
          return;
        }
        const imported = parsed.theme;
        const idConflict = customThemes.some((theme) => theme.id === imported.id);
        const nameConflict = !isThemeNameAvailable(imported.name, customThemes);
        if (idConflict || nameConflict) {
          if (idConflict) {
            const existing = customThemes.find((theme) => theme.id === imported.id)!;
            const replace = window.confirm(
              `已存在相同主题 ID 的主题“${existing.name}”。\n点击“确定”将打开它并让你决定保存（替换）；点击“取消”将另存为新主题。`,
            );
            if (replace) {
              openDraftForImportedTheme(imported, 'edit', existing);
              pushToast('已载入导入内容，请在编辑器中保存以替换或另存为。', 'info');
              return;
            }
            imported.id = newThemeId();
          }
          openDraftForImportedTheme(imported, 'create');
          pushToast('主题名冲突：请改名后再保存。', 'info');
          return;
        }
        const next = [...customThemes, imported];
        if (!persistCustomThemes(next)) return;
        setCustomThemes(next);
        pushToast(`已导入主题：${imported.name}`, 'success');
      } catch (error) {
        pushToast(`导入失败：${describeError(error)}`, 'error');
      }
    },
    [clearDraft, confirmDiscardDraft, customThemes, openDraftForImportedTheme, persistCustomThemes, pushToast],
  );

  const handleImportDsthemeFile = useCallback(
    async (file: File): Promise<void> => {
      if (file.size > DSTHEME_MAX_BYTES) {
        setDsthemePending({
          report: createDsthemeFailureReport(
            file.name,
            `.dstheme 超过 ${Math.round(DSTHEME_MAX_BYTES / 1024)} KiB 的导入上限，未读取文件。`,
          ),
          existingThemeId: null,
          existingThemeName: null,
        });
        return;
      }
      let report: DsthemeReport;
      try {
        report = parseDstheme(await file.text(), {
          fileName: file.name,
          availableSystemFonts: fontRuntime.systemFonts,
        });
      } catch (error) {
        report = createDsthemeFailureReport(
          file.name,
          `无法读取 .dstheme：${describeError(error)}`,
        );
      }
      let existingThemeId: string | null = null;
      let existingThemeName: string | null = null;
      if (report.theme && report.sourceIdentifier) {
        const candidates = provenanceRecords
          .filter((record) => record.sourceIdentifier === report.sourceIdentifier)
          .sort((a, b) => b.importedAt.localeCompare(a.importedAt));
        for (const record of candidates) {
          const theme = customThemes.find((item) => item.id === record.ownThemeId);
          if (theme) {
            existingThemeId = theme.id;
            existingThemeName = theme.name;
            break;
          }
        }
      }
      setDsthemePending({ report, existingThemeId, existingThemeName });
    },
    [customThemes, fontRuntime.systemFonts, provenanceRecords],
  );

  const handleConfirmDsthemeImport = useCallback(
    (result: { mode: 'new' | 'replace'; name: string }): void => {
      if (!dsthemePending) return;
      const { report, existingThemeId } = dsthemePending;
      if (!report.theme || report.errors.length > 0) {
        pushToast('该 .dstheme 未通过转换，无法保存。', 'error');
        return;
      }
      const existing = existingThemeId
        ? customThemes.find((theme) => theme.id === existingThemeId)
        : undefined;
      if (result.mode === 'replace' && !existing) {
        pushToast('要替换的主题已不存在；请改为另存为新主题。', 'info');
        setDsthemePending((current) =>
          current
            ? { ...current, existingThemeId: null, existingThemeName: null }
            : current,
        );
        return;
      }
      if (
        result.mode === 'replace' &&
        existing &&
        themeDraft &&
        themeDraft.originalId === existing.id &&
        themeDraftDirty &&
        !window.confirm('该主题正在编辑且含有未保存修改。替换会放弃这些修改，继续吗？')
      ) {
        return;
      }

      const candidate = cloneTheme(report.theme);
      if (result.mode === 'replace' && existing) {
        candidate.id = existing.id;
        candidate.name = existing.name;
      } else {
        candidate.id = newThemeId();
        candidate.name = result.name.trim();
      }
      const validation = validateThemeObject(candidate);
      if (!validation.ok) {
        pushToast(
          `无法保存主题：${validation.errors[0]?.message ?? '校验失败'}`,
          'error',
        );
        return;
      }
      if (result.mode !== 'replace') {
        if (!isThemeNameAvailable(candidate.name, customThemes)) {
          pushToast('主题名称已被内置、映射或自定义主题占用，请改名后重试。', 'error');
          return;
        }
        if (customThemes.some((theme) => theme.id === candidate.id)) {
          pushToast('生成的主题 ID 冲突，请重试。', 'error');
          return;
        }
      }
      const nextThemes =
        result.mode === 'replace' && existing
          ? customThemes.map((theme) => (theme.id === existing.id ? candidate : theme))
          : [...customThemes, candidate];
      const nextProvenance = [
        ...provenanceRecords.filter((record) => record.ownThemeId !== candidate.id),
        provenanceRecordFromReport(candidate.id, report),
      ];
      if (!persistCustomThemes(nextThemes)) return;
      try {
        saveDsthemeProvenance(nextProvenance);
      } catch (error) {
        try {
          saveCustomThemes(customThemes);
        } catch {
          // Best-effort rollback; the user-facing error below is authoritative.
        }
        pushToast(`无法保存导入溯源，已取消导入：${describeError(error)}`, 'error');
        return;
      }
      setCustomThemes(nextThemes);
      setProvenanceRecords(nextProvenance);
      if (
        result.mode === 'replace' &&
        themeDraft &&
        themeDraft.originalId === candidate.id
      ) {
        setThemeDraft({
          theme: cloneTheme(candidate),
          baselineTheme: cloneTheme(candidate),
          originalId: candidate.id,
          originalName: candidate.name,
          mode: 'edit',
        });
      }
      setDsthemePending(null);
      pushToast(
        result.mode === 'replace'
          ? `已替换主题：${candidate.name}`
          : `已导入主题：${candidate.name}`,
        'success',
      );
    },
    [
      customThemes,
      dsthemePending,
      persistCustomThemes,
      provenanceRecords,
      pushToast,
      themeDraft,
      themeDraftDirty,
    ],
  );

  const openThemeCode = useCallback((): void => {
    if (!themeDraft) return;
    setThemeCodeOpen(true);
  }, [themeDraft]);

  const handleOpenCodeFromModal = useCallback((): void => {
    setThemeCodeOpen(false);
  }, []);

  const handleApplyCodeDraft = useCallback((theme: DeckTheme): void => {
    setThemeDraft((current) => (current ? { ...current, theme } : current));
    setThemeCodeOpen(false);
  }, []);

  const handleSaveCodeTheme = useCallback(
    (theme: DeckTheme): void => {
      const ok = saveThemeCandidate(theme, { closeCode: true });
      if (ok) setThemeCodeOpen(false);
    },
    [saveThemeCandidate],
  );

  const handleSaveAsNewCodeTheme = useCallback(
    (theme: DeckTheme): void => {
      const ok = saveThemeCandidate(theme, { asNew: true });
      if (ok) setThemeCodeOpen(false);
    },
    [saveThemeCandidate],
  );

  const handlePreviewBuiltin = useCallback((entry: BuiltinThemeEntry): void => {
    handleSelectPreviewBuiltin(entry);
    clearSourceThemeNotice();
  }, [clearSourceThemeNotice, handleSelectPreviewBuiltin]);


  const commitRemoteFailures = useCallback(
    (next: Record<string, string>): void => {
      remoteFailuresRef.current = next;
      setRemoteFailures(next);
    },
    [],
  );

  const runRemoteImagePreparation = useCallback(
    async (
      sourceUrls: string[],
      purpose: OfflineJobState['purpose'],
    ): Promise<{
      cancelled: boolean;
      results: RemoteImagePreparationResult[];
      library: RemoteLibrarySnapshot;
    }> => {
      const urls = Array.from(new Set(sourceUrls));
      if (urls.length === 0) {
        return {
          cancelled: false,
          results: [],
          library: getRemoteResourceLibrarySnapshot(),
        };
      }
      if (offlineRunningRef.current) {
        pushToast('已有离线准备正在进行，请等待完成或取消。', 'info');
        return {
          cancelled: true,
          results: [],
          library: getRemoteResourceLibrarySnapshot(),
        };
      }
      offlineRunningRef.current = true;
      const id = (offlineSeqRef.current += 1);
      const controller = new AbortController();
      offlineAbortRef.current = controller;
      const uniqueResultHosts = remoteHostsForUrls(urls);
      setOfflineJob({
        id,
        purpose,
        urls,
        total: urls.length,
        completed: 0,
        failed: 0,
        hosts: uniqueResultHosts,
        results: [],
      });
      const clearedFailures = { ...remoteFailuresRef.current };
      for (const url of urls) delete clearedFailures[url];
      commitRemoteFailures(clearedFailures);

      let cancelled = false;
      try {
        const outcome = await prepareRemoteImages(urls, {
          signal: controller.signal,
          onProgress: (completed, _total, result) => {
            setOfflineJob((current) => {
              if (!current || current.id !== id) return current;
              const results = [...current.results, result];
              return {
                ...current,
                completed,
                results,
                failed: results.filter(
                  (item) => !item.ok && item.code !== 'aborted',
                ).length,
              };
            });
          },
        });
        cancelled = outcome.cancelled;
        const nextFailures = { ...remoteFailuresRef.current };
        for (const item of outcome.items) {
          if (item.ok) {
            delete nextFailures[item.url];
          } else if (item.code !== 'aborted') {
            nextFailures[item.url] = item.error ?? '远程图片下载失败';
          }
        }
        commitRemoteFailures(nextFailures);
        const library = await refreshRemoteResourceLibrary();
        const successCount = outcome.items.filter((item) => item.ok).length;
        const failedCount = outcome.items.filter(
          (item) => !item.ok && item.code !== 'aborted',
        ).length;
        const unfinishedCount =
          outcome.total -
          outcome.items.length +
          outcome.items.filter((item) => item.code === 'aborted').length;
        if (outcome.cancelled || unfinishedCount > 0) {
          pushToast(
            `离线准备已取消：已缓存 ${successCount} 张${failedCount ? `，失败 ${failedCount} 张` : ''}${unfinishedCount ? `，未完成 ${unfinishedCount} 张` : ''}。`,
            'info',
          );
        } else if (failedCount > 0) {
          pushToast(
            `离线准备完成：已缓存 ${successCount} 张，失败 ${failedCount} 张。请在设置中查看失败项。`,
            'error',
          );
        } else {
          pushToast(`离线准备完成：已缓存 ${successCount} 张远程图片。`, 'success');
        }
        return { cancelled, results: outcome.items, library };
      } catch (error) {
        const library = await refreshRemoteResourceLibrary();
        pushToast(`离线准备失败：${describeError(error)}`, 'error');
        return { cancelled: true, results: [], library };
      } finally {
        offlineRunningRef.current = false;
        offlineAbortRef.current = null;
        setOfflineJob(null);
      }
    },
    [commitRemoteFailures, pushToast],
  );

  const cancelOfflinePreparation = useCallback((): void => {
    offlineAbortRef.current?.abort();
  }, []);

  const handlePrepareMissingRemoteImages = useCallback((): void => {
    if (!deck) return;
    if (offlineRunningRef.current) {
      pushToast('已有离线准备正在进行，请等待完成或取消。', 'info');
      return;
    }
    if (uncachedRemoteImageUrls.length === 0) {
      pushToast('当前文档的远程图片已全部缓存。', 'info');
      return;
    }
    void runRemoteImagePreparation(uncachedRemoteImageUrls, 'manual');
  }, [deck, pushToast, runRemoteImagePreparation, uncachedRemoteImageUrls]);

  const handleFetchRemoteResource = useCallback(
    (url: string): void => {
      if (!deck) return;
      void runRemoteImagePreparation([url], 'manual');
    },
    [deck, runRemoteImagePreparation],
  );

  const handleRemoveRemoteResource = useCallback(
    async (url: string): Promise<void> => {
      try {
        await removeRemoteResourceFromLibrary(url);
        const next = { ...remoteFailuresRef.current };
        delete next[url];
        commitRemoteFailures(next);
        pushToast('已移除该远程图片的本地缓存；源 Markdown 未改动。', 'success');
      } catch (error) {
        pushToast(`移除远程图片缓存失败：${describeError(error)}`, 'error');
      }
    },
    [commitRemoteFailures, pushToast],
  );

  const confirmAutoOfflineHostAccess = useCallback((): boolean => {
    const imageUrls = remoteReferences
      .filter((reference) => reference.kind === 'image')
      .map((reference) => reference.url);
    const hosts = remoteHostsForUrls(imageUrls);
    const hostMessage =
      hosts.length > 0
        ? `将访问以下远程图片主机：${hosts.join('、')}。`
        : '当前文档没有远程图片；若之后添加，将在进入演示或导出前访问其主机。';
    return window.confirm(
      `自动离线准备默认关闭。启用后，只会在你进入演示或导出前、且浏览器在线时，把远程图片下载到应用本地资源库。\n${hostMessage}\n打开文件、加载网格和启动应用不会自动联网；缓存不会写回 Markdown 或用户目录。\n\n是否启用自动离线准备？`,
    );
  }, [remoteReferences]);

  const setDocumentOfflineOverride = useCallback(
    (
      field: keyof DocumentOfflineOverrides,
      value: boolean | undefined,
    ): void => {
      if (!currentDocumentKey) return;
      setDocumentOfflineOverrides((previous) => {
        const current = previous[currentDocumentKey] ?? {};
        const nextEntry: DocumentOfflineOverrides = { ...current };
        if (value === undefined) delete nextEntry[field];
        else nextEntry[field] = value;
        const next = { ...previous };
        if (Object.keys(nextEntry).length === 0) delete next[currentDocumentKey];
        else next[currentDocumentKey] = nextEntry;
        return next;
      });
    },
    [currentDocumentKey],
  );

  const handleAllowRemoteImagesOverrideChange = useCallback(
    (value: boolean | undefined): void => {
      setDocumentOfflineOverride('allowRemoteImages', value);
    },
    [setDocumentOfflineOverride],
  );

  const handleAutoOfflinePrepareChange = useCallback(
    (enabled: boolean): void => {
      const nextEffective =
        currentDocumentOfflineOverrides?.autoOfflinePrepare ?? enabled;
      if (
        nextEffective &&
        !effectiveAutoOfflinePrepare &&
        !confirmAutoOfflineHostAccess()
      ) {
        return;
      }
      setAutoOfflinePrepare(enabled);
    },
    [
      confirmAutoOfflineHostAccess,
      currentDocumentOfflineOverrides?.autoOfflinePrepare,
      effectiveAutoOfflinePrepare,
    ],
  );

  const handleAutoOfflinePrepareOverrideChange = useCallback(
    (value: boolean | undefined): void => {
      const nextEffective = value ?? autoOfflinePrepare;
      if (
        nextEffective &&
        !effectiveAutoOfflinePrepare &&
        !confirmAutoOfflineHostAccess()
      ) {
        return;
      }
      setDocumentOfflineOverride('autoOfflinePrepare', value);
    },
    [
      autoOfflinePrepare,
      confirmAutoOfflineHostAccess,
      effectiveAutoOfflinePrepare,
      setDocumentOfflineOverride,
    ],
  );

  const prepareForOfflineAction = useCallback(
    async (
      purpose: 'presentation' | 'export',
    ): Promise<PreflightSummary | null> => {
      let actionPreflight = preflight;
      if (!effectiveAutoOfflinePrepare) return actionPreflight;
      const urls = uncachedRemoteImageUrls;
      if (urls.length === 0) return actionPreflight;
      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        pushToast(
          '当前处于离线状态，已跳过自动离线准备；演示或导出仍会按未缓存的远程资源处理。',
          'info',
        );
        return actionPreflight;
      }
      const outcome = await runRemoteImagePreparation(urls, purpose);
      if (outcome.cancelled) return null;
      actionPreflight = makePreflight(
        outcome.library.items,
        remoteFailuresRef.current,
        outcome.library.error,
      );
      return actionPreflight;
    },
    [
      effectiveAutoOfflinePrepare,
      makePreflight,
      preflight,
      pushToast,
      runRemoteImagePreparation,
      uncachedRemoteImageUrls,
    ],
  );

  // Presentation session ------------------------------------------------------
  const writeActiveSnapshot = useCallback(
    (visibleIndex: number, buildStep: number, buildTotal: number): boolean => {
      if (!deck || visible.length === 0 || !effectiveTheme) return false;
      const assetsMap: Record<string, string> = {};
      const assetMediaMap: Record<string, { width: number; height: number }> = {};
      const assetFailureMap: Record<string, { code: string; message: string }> = {};
      for (const asset of loadedDoc?.assets ?? []) {
        if (asset.url) assetsMap[asset.path] = asset.url;
        if (asset.mediaInfo) assetMediaMap[asset.path] = asset.mediaInfo;
        if (asset.pdfError) {
          assetFailureMap[asset.path] = {
            code: asset.pdfError.code,
            message: asset.pdfError.message,
          };
        }
      }
      return writePresentationSnapshot({
        active: true,
        ended: false,
        source: loadedDoc?.source ?? '',
        fileName: loadedDoc?.fileName ?? '',
        theme: effectiveTheme,
        visibleIndex: Math.max(0, Math.min(visible.length - 1, visibleIndex)),
        buildStep,
        buildTotal,
        allowRemoteImages: effectiveAllowRemoteImages,
        allowDeepAutoscale,
        assets: assetsMap,
        assetMedia: assetMediaMap,
        assetFailures: assetFailureMap,
        assetBaseDir: loadedDoc?.assetBaseDir ?? '',
        startedAt: presentationStartedAtRef.current || Date.now(),
        updatedAt: Date.now(),
      });
    },
    [effectiveAllowRemoteImages, allowDeepAutoscale, deck, loadedDoc, effectiveTheme, visible.length],
  );


  const openPresenterWindowAt = useCallback((screen?: PresentationScreen): Window | null => {
    let win: Window | null = null;
    try {
      win = window.open(
        buildPresenterUrl(),
        PRESENTER_WINDOW_NAME,
        presenterWindowFeatures(screen ?? null),
      );
    } catch {
      return null;
    }
    if (!win) return null;
    presenterWindowRef.current = win;
    win.focus();
    return win;
  }, []);

  const closePresenterWindow = useCallback((): void => {
    const win = presenterWindowRef.current;
    presenterWindowRef.current = null;
    if (win && !win.closed) {
      try {
        win.close();
      } catch {
        // PresenterApp closes itself once it observes the ended snapshot.
      }
    }
  }, []);

  const attemptAutomaticPresenter = useCallback(
    async (visibleIndex: number, buildTotal: number): Promise<void> => {
      presentationScreenPlanRef.current = null;
      if (!autoPresenter) return;
      const discovery = await discoverPresentationScreens();
      if (discovery.kind === 'single') return;
      if (discovery.kind === 'unsupported') {
        pushToast('当前浏览器不支持自动多屏演讲者视图；仍可按 P 手动打开。', 'info');
        return;
      }
      if (discovery.kind === 'permission-denied') {
        pushToast(
          '未获得屏幕访问权限，未自动打开演讲者视图；允许窗口管理权限后重试，或按 P 手动打开。',
          'info',
        );
        return;
      }
      if (discovery.kind === 'failed') {
        pushToast('无法获取多显示器信息，未自动打开演讲者视图；可按 P 手动打开。', 'info');
        return;
      }
      const { plan } = discovery;
      if (presenterWindowRef.current && !presenterWindowRef.current.closed) {
        closePresenterWindow();
      }
      if (!writeActiveSnapshot(visibleIndex, 0, buildTotal)) {
        pushToast('无法保存放映状态，演讲者视图可能无法同步。', 'error');
        return;
      }
      let fullscreenPromise: Promise<void>;
      try {
        fullscreenPromise = document.documentElement.requestFullscreen({
          screen: plan.audience,
        } as unknown as FullscreenOptions);
      } catch {
        pushToast('无法让投影片在扩展显示器全屏；已回退为手动打开演讲者视图。', 'info');
        return;
      }
      const win = openPresenterWindowAt(plan.presenter);
      if (!win) {
        try {
          await fullscreenPromise;
        } catch {
          // The audience may stay on its current display; the manual path remains available.
        }
        pushToast('演讲者窗口被浏览器拦截，请允许弹窗后按 P 重试。', 'error');
        return;
      }
      try {
        await fullscreenPromise;
      } catch {
        closePresenterWindow();
        pushToast('无法让投影片在扩展显示器全屏；已回退为手动打开演讲者视图。', 'info');
        return;
      }
      presentationScreenPlanRef.current = plan;
    },
    [autoPresenter, closePresenterWindow, openPresenterWindowAt, pushToast, writeActiveSnapshot],
  );

  const startPresentation = useCallback(async (): Promise<void> => {
    if (!deck || !effectiveTheme || visible.length === 0) {
      pushToast('当前没有可放映的可见幻灯片。', 'error');
      return;
    }
    if (offlineRunningRef.current) {
      pushToast('请先完成或取消正在进行的离线准备。', 'info');
      return;
    }
    if (aux === 'drawer' && !confirmDiscardDraft()) return;
    const actionPreflight = await prepareForOfflineAction('presentation');
    if (!actionPreflight) return;
    if (!confirmContinueWithOfflineDependencies(actionPreflight, '开始放映')) return;
    clearDraft();
    if (aux) setAux(null);
    viewModeBeforePresentRef.current = viewMode;
    presentationStartedAtRef.current = Date.now();
    presentationWriteErrorRef.current = false;
    lastPresentationCommandRef.current = null;
    presentationScreenPlanRef.current = null;
    screenSwapInProgressRef.current = false;
    fullscreenExitIntentAtRef.current = 0;
    const startSlide = visible[currentVisibleIndex];
    const startBuildTotal =
      startSlide && deck
        ? getSlideBuildStepCount(
            startSlide.renderBody ?? startSlide.body,
            startSlide.settings.builds ?? deck.settings.builds,
            startSlide.settings.buildLists ?? deck.settings.buildLists,
          )
        : 0;
    try {
      await attemptAutomaticPresenter(currentVisibleIndex, startBuildTotal);
    } catch {
      pushToast('多屏演讲者视图自动设置失败；已回退为手动打开演讲者视图。', 'info');
    }
    setPresentBuildStep(0);
    setPresentIndex(currentVisibleIndex);
    setIsPresenting(true);
  }, [
    aux,
    attemptAutomaticPresenter,
    clearDraft,
    confirmDiscardDraft,
    currentVisibleIndex,
    deck,
    effectiveTheme,
    prepareForOfflineAction,
    pushToast,
    viewMode,
    visible,
  ]);

  const markFullscreenExitIntent = useCallback((): void => {
    fullscreenExitIntentAtRef.current = performance.now();
  }, []);

  const handleEndPresentation = useCallback((): void => {
    if (!isPresenting) return;
    const presented = presentSlide;
    presentationScreenPlanRef.current = null;
    screenSwapInProgressRef.current = false;
    setIsPresenting(false);
    markPresentationEnded();
    closePresenterWindow();
    if (document.fullscreenElement) {
      markFullscreenExitIntent();
      void document.exitFullscreen().catch(() => undefined);
    }
    if (presented) setCurrentSlideIndex(presented.index);
    setViewMode(viewModeBeforePresentRef.current);
  }, [
    closePresenterWindow,
    isPresenting,
    markFullscreenExitIntent,
    presentSlide,
  ]);

  const performScreenSwap = useCallback(
    async (origin: 'audience' | 'presenter'): Promise<void> => {
      if (!isPresenting || !autoPresenter || screenSwapInProgressRef.current) return;
      const currentPlan = presentationScreenPlanRef.current;
      const presenterWin = presenterWindowRef.current;
      if (!currentPlan || !presenterWin || presenterWin.closed) return;
      screenSwapInProgressRef.current = true;
      const nextPlan = swapPresentationScreenPlan(currentPlan);
      const targetBounds = presenterWindowBounds(nextPlan.presenter);
      let presenterMoved = false;
      try {
        if (!targetBounds) throw new Error('missing presenter screen bounds');
        // Move the existing presenter window first. This keeps the presenter
        // page, its timer state, and the current/next/notes rendering intact.
        presenterWin.moveTo(targetBounds.left, targetBounds.top);
        presenterWin.resizeTo(targetBounds.width, targetBounds.height);
        presenterMoved = true;
        const fullscreenPromise = document.documentElement.requestFullscreen({
          screen: nextPlan.audience,
        } as unknown as FullscreenOptions);
        await fullscreenPromise;
        // The presentation may have ended while the browser was processing the
        // fullscreen request. Only publish the swapped roles for the live show.
        if (presentationScreenPlanRef.current !== currentPlan) return;
        presentationScreenPlanRef.current = nextPlan;
        if (origin === 'presenter') {
          window.requestAnimationFrame(() => {
            if (!presenterWin.closed) presenterWin.focus();
          });
        }
      } catch {
        if (presenterMoved) {
          const oldBounds = presenterWindowBounds(currentPlan.presenter);
          if (oldBounds) {
            try {
              presenterWin.moveTo(oldBounds.left, oldBounds.top);
              presenterWin.resizeTo(oldBounds.width, oldBounds.height);
            } catch {
              // Keep the original screen roles if the presenter window itself
              // cannot be moved back; the slides and sync state are untouched.
            }
          }
        }
        pushToast('无法交换屏幕；已保留当前布局。', 'info');
      } finally {
        screenSwapInProgressRef.current = false;
      }
    },
    [autoPresenter, isPresenting, pushToast],
  );

  useEffect(() => {
    if (!isPresenting) return;
    fullscreenWasActiveRef.current = Boolean(document.fullscreenElement);
    const handler = (): void => {
      const fullscreen = Boolean(document.fullscreenElement);
      const wasFullscreen = fullscreenWasActiveRef.current;
      fullscreenWasActiveRef.current = fullscreen;
      if (!wasFullscreen && fullscreen) {
        fullscreenExitIntentAtRef.current = 0;
        return;
      }
      if (!wasFullscreen || fullscreen) return;
      const intended =
        performance.now() - fullscreenExitIntentAtRef.current < 1000;
      fullscreenExitIntentAtRef.current = 0;
      // Browsers consume Escape while in native fullscreen. Treat an unexpected
      // fullscreen exit as the user ending the show, while F/the fullscreen
      // button and our own cleanup mark an intentional exit first.
      if (!intended) handleEndPresentation();
    };
    document.addEventListener('fullscreenchange', handler);
    return () => document.removeEventListener('fullscreenchange', handler);
  }, [handleEndPresentation, isPresenting]);

  const presentAdvance = useCallback((): void => {
    if (!isPresenting) return;
    if (presentBuildStep < presentBuildTotal) {
      setPresentBuildStep((step) => step + 1);
      return;
    }
    if (presentIndexSafe < visible.length - 1) {
      setPresentIndex(presentIndexSafe + 1);
      setPresentBuildStep(0);
    }
  }, [isPresenting, presentBuildStep, presentBuildTotal, presentIndexSafe, visible.length]);

  const presentRetreat = useCallback((): void => {
    if (!isPresenting) return;
    if (presentBuildStep > 0) {
      setPresentBuildStep((step) => step - 1);
      return;
    }
    if (presentIndexSafe > 0 && deck) {
      const previous = visible[presentIndexSafe - 1];
      const previousTotal = previous
        ? getSlideBuildStepCount(
            previous.renderBody ?? previous.body,
            previous.settings.builds ?? deck.settings.builds,
            previous.settings.buildLists ?? deck.settings.buildLists,
          )
        : 0;
      setPresentIndex(presentIndexSafe - 1);
      setPresentBuildStep(previousTotal);
    }
  }, [deck, isPresenting, presentBuildStep, presentIndexSafe, visible]);

  const presentFirst = useCallback((): void => {
    if (!isPresenting) return;
    setPresentIndex(0);
    setPresentBuildStep(0);
  }, [isPresenting]);

  const presentLast = useCallback((): void => {
    if (!isPresenting || visible.length === 0) return;
    const lastIndex = visible.length - 1;
    const last = visible[lastIndex];
    const total =
      last && deck
        ? getSlideBuildStepCount(
            last.renderBody ?? last.body,
            last.settings.builds ?? deck.settings.builds,
            last.settings.buildLists ?? deck.settings.buildLists,
          )
        : 0;
    setPresentIndex(lastIndex);
    setPresentBuildStep(total);
  }, [deck, isPresenting, visible]);

  useEffect(() => {
    if (!isPresenting) return;
    setPresentIndex((index) => Math.max(0, Math.min(index, visible.length - 1)));
  }, [isPresenting, visible.length]);

  useEffect(() => {
    if (!isPresenting) return;
    setPresentBuildStep((step) => Math.max(0, Math.min(step, presentBuildTotal)));
  }, [isPresenting, presentBuildTotal]);

  const handleOpenPresenterWindow = useCallback((): void => {
    if (!isPresenting) return;
    if (!writeActiveSnapshot(presentIndexSafe, presentBuildStep, presentBuildTotal)) {
      pushToast('无法保存放映状态，演讲者视图可能无法同步。', 'error');
      return;
    }
    if (presenterWindowRef.current && !presenterWindowRef.current.closed) {
      presenterWindowRef.current.focus();
      return;
    }
    const win = openPresenterWindowAt(presentationScreenPlanRef.current?.presenter);
    if (!win) {
      pushToast('演讲者窗口被浏览器拦截，请允许弹窗后重试。', 'error');
      return;
    }
  }, [
    isPresenting,
    openPresenterWindowAt,
    presentBuildStep,
    presentBuildTotal,
    presentIndexSafe,
    pushToast,
    writeActiveSnapshot,
  ]);

  useEffect(() => {
    if (!isPresenting) return;
    const ok = writeActiveSnapshot(presentIndexSafe, presentBuildStep, presentBuildTotal);
    if (!ok && !presentationWriteErrorRef.current) {
      presentationWriteErrorRef.current = true;
      pushToast('无法写入放映状态，演讲者视图可能无法同步。', 'error');
    }
  }, [isPresenting, presentIndexSafe, presentBuildStep, presentBuildTotal, pushToast, writeActiveSnapshot]);

  useEffect(() => {
    if (!isPresenting) return;
    const handler = (event: StorageEvent): void => {
      if (event.key !== PRESENTATION_COMMAND_KEY) return;
      const command = readPresentationCommand();
      if (!command || lastPresentationCommandRef.current === command.nonce) return;
      lastPresentationCommandRef.current = command.nonce;
      if (command.type === 'end') {
        handleEndPresentation();
        return;
      }
      if (command.type === 'next') {
        presentAdvance();
        return;
      }
      if (command.type === 'prev') {
        presentRetreat();
        return;
      }
      if (command.type === 'goto') {
        setPresentIndex(Math.max(0, Math.min(visible.length - 1, command.index ?? presentIndexSafe)));
        setPresentBuildStep(0);
        return;
      }
      if (command.type === 'swap-screens') {
        void performScreenSwap('presenter');
      }
    };
    window.addEventListener('storage', handler);
    return () => window.removeEventListener('storage', handler);
  }, [
    handleEndPresentation,
    isPresenting,
    performScreenSwap,
    presentAdvance,
    presentIndexSafe,
    presentRetreat,
    visible.length,
  ]);

  // Export -------------------------------------------------------------------
  const handleExportSlideReady = useCallback((index: number): void => {
    if (exportReadySetRef.current.has(index)) return;
    exportReadySetRef.current.add(index);
    setExportReadyCount(exportReadySetRef.current.size);
  }, []);

  const startExport = useCallback(
    async (kind: ExportJob['kind']): Promise<void> => {
      if (!deck || !effectiveTheme || exportJob) return;
      if (visible.length === 0) {
        pushToast('当前没有可导出的可见幻灯片。', 'error');
        return;
      }
      if (offlineRunningRef.current) {
        pushToast('请先完成或取消正在进行的离线准备。', 'info');
        return;
      }
      if (aux === 'drawer' && !confirmDiscardDraft()) return;
      const actionPreflight = await prepareForOfflineAction('export');
      if (!actionPreflight) return;
      if (
        effectiveAutoOfflinePrepare &&
        actionPreflight.offlineStatus !== 'ready' &&
        !confirmContinueWithOfflineDependencies(actionPreflight, '继续导出')
      ) {
        return;
      }
      clearDraft();
      setAux(null);
      exportReadySetRef.current = new Set<number>();
      setExportReadyCount(0);
      exportFinalizeRef.current = null;
      setExportPhase('preparing');
      const remoteAssets = exportAssetsFromRemoteLibrary(
        getRemoteResourceLibrarySnapshot().items,
      );
      setExportJob({
        id: (exportSeqRef.current += 1),
        kind,
        deck,
        slides: [...visible],
        theme: effectiveTheme,
        assets: [...(loadedDoc?.assets ?? []), ...remoteAssets],
        fileName: loadedDoc?.fileName ?? 'presentation',
        baseWidth: baseDimensions.width,
        baseHeight: baseDimensions.height,
      });
    },
    [
      aux,
      baseDimensions.height,
      baseDimensions.width,
      clearDraft,
      confirmDiscardDraft,
      deck,
      loadedDoc,
      effectiveAutoOfflinePrepare,
      effectiveTheme,
      exportJob,
      prepareForOfflineAction,
      pushToast,
      visible,
    ],
  );

  useEffect(() => {
    if (!exportJob || exportJob.kind !== 'print') return;
    const style = document.createElement('style');
    style.dataset.deckupPrintPage = 'true';
    style.textContent = `@page { size: ${exportJob.baseWidth}px ${exportJob.baseHeight}px; margin: 0; }`;
    document.head.appendChild(style);
    return () => style.remove();
  }, [exportJob]);

  useEffect(() => {
    if (!exportJob || exportJob.kind !== 'print') return;
    const handler = (): void => {
      exportFinalizeRef.current = null;
      setExportJob(null);
      setExportPhase('idle');
      pushToast('打印对话框已关闭。', 'info');
    };
    window.addEventListener('afterprint', handler);
    return () => window.removeEventListener('afterprint', handler);
  }, [exportJob, pushToast]);

  useEffect(() => {
    if (!exportJob) return;
    if (exportReadyCount < exportJob.slides.length) return;
    if (exportFinalizeRef.current === exportJob.id) return;
    exportFinalizeRef.current = exportJob.id;
    const job = exportJob;
    const run = async (): Promise<void> => {
      try {
        setExportPhase(job.kind === 'html' ? 'building' : 'printing');
        await document.fonts?.ready.catch(() => undefined);
        await new Promise<void>((resolve) => {
          requestAnimationFrame(() => {
            requestAnimationFrame(() => resolve());
          });
        });
        if (job.kind === 'html') {
          const stage = document.querySelector<HTMLElement>(
            '.export-stage[data-purpose="html"]',
          );
          if (!stage) throw new Error('导出预览尚未就绪。');
          const result = await buildHtmlExport({
            deck: job.deck,
            slides: job.slides,
            theme: job.theme,
            fileName: job.fileName,
            assets: job.assets,
            stage,
            baseWidth: job.baseWidth,
            baseHeight: job.baseHeight,
          });
          downloadBlobFile(result.fileName, result.blob);
          exportFinalizeRef.current = null;
          setExportJob(null);
          setExportPhase('idle');
          pushToast(
            `HTML 导出已完成（${(result.byteLength / 1024 / 1024).toFixed(1)} MB），请查看浏览器下载。`,
            'success',
          );
        } else {
          window.print();
        }
      } catch (error) {
        exportFinalizeRef.current = null;
        setExportJob(null);
        setExportPhase('idle');
        pushToast(`导出失败：${describeError(error)}`, 'error');
      }
    };
    void run();
  }, [exportJob, exportReadyCount, pushToast]);

  const handleInstall = useCallback(async (): Promise<void> => {
    if (!installPrompt) return;
    await installPrompt.prompt();
    try {
      await installPrompt.userChoice;
    } catch {
      // Ignore dismissal.
    }
    setInstallPrompt(null);
  }, [installPrompt]);

  const openSingle = useCallback((index: number): void => {
    setCurrentSlideIndex(index);
    setViewMode('single');
  }, []);

  const openGrid = useCallback((): void => {
    setViewMode('grid');
  }, []);

  const handleNavigateAnchor = useCallback(
    (targetSlideIndex: number): void => {
      if (!deck) return;
      const target = deck.slides.find(
        (slide) => slide.index === targetSlideIndex && !slide.hidden,
      );
      if (!target) return;
      if (isPresenting) {
        const visibleTargetIndex = visible.findIndex(
          (slide) => slide.index === targetSlideIndex,
        );
        if (visibleTargetIndex >= 0) {
          setPresentIndex(visibleTargetIndex);
          setPresentBuildStep(0);
        }
        return;
      }
      setCurrentSlideIndex(targetSlideIndex);
    },
    [deck, isPresenting, visible],
  );

  const closeDrawer = useCallback((): void => {
    closeAux();
  }, [closeAux]);

  const handleReloadFromSettings = useCallback((): void => {
    void handleReload();
  }, [handleReload]);

  const handleShowReloadError = useCallback((): void => {
    if (syncError) pushToast(syncError, 'error');
  }, [pushToast, syncError]);

  const handleClearLocalData = useCallback(async (): Promise<void> => {
    if (clearingLocalData) return;
    if (isPresenting || exportJob || themeCodeOpen || dsthemePending || offlineRunningRef.current) {
      pushToast('请先结束放映或导出、完成或取消离线准备，并关闭当前弹窗，再清除本地数据。', 'info');
      return;
    }
    const confirmed = window.confirm(
      '将清除本浏览器中的 Decklide 设置、主题库、主题导入来源、本机字体授权缓存、导入字体、最近工作区、远程图片本地资源库与放映会话数据。不会删除磁盘上的 Markdown、媒体或用户目录。是否继续？',
    );
    if (!confirmed) return;
    setClearingLocalData(true);
    try {
      let fontError: string | undefined;
      let workspaceError: string | undefined;
      try {
        const fontResult = await clearLocalFontData();
        if (!fontResult.ok) fontError = fontResult.error;
      } catch (error) {
        fontError = describeError(error);
      }
      try {
        await clearRecentWorkspaces();
      } catch (error) {
        workspaceError = describeError(error);
      }
      let remoteError: string | undefined;
      try {
        await clearRemoteResourceLibrary();
      } catch (error) {
        remoteError = describeError(error);
      }
      for (const key of Object.keys(localStorage)) {
        if (key.startsWith('deckup.v0.12.0.')) {
          localStorage.removeItem(key);
        }
      }
      setCustomThemes([]);
      setProvenanceRecords([]);
      setRecentWorkspaces([]);
      setLoadedDoc((current) =>
        current?.workspace
          ? { ...current, workspace: { ...current.workspace, id: null } }
          : current,
      );
      setThemeOverride(null);
      setThemeDraft(null);
      setThemeSourceNotice(null);
      setThemeCodeOpen(false);
      setDsthemePending(null);
      setAllowRemoteImages(false);
      setAutoOfflinePrepare(false);
      setAllowDeepAutoscale(false);
      setAutoPresenter(true);
      setDocumentOfflineOverrides({});
      commitRemoteFailures({});
      setDrawerTab('settings');
      setAux('drawer');
      if (fontError || workspaceError || remoteError) {
        pushToast(
          `本地数据未能完全清除：${[fontError, workspaceError, remoteError].filter(Boolean).join('；')}`,
          'error',
        );
      } else {
        pushToast(
          '已清除本浏览器的 Decklide 本地数据；磁盘上的 Markdown、媒体与目录未改动。',
          'success',
        );
      }
    } catch (error) {
      pushToast(`清除本地数据失败：${describeError(error)}`, 'error');
    } finally {
      setClearingLocalData(false);
    }
  }, [
    clearingLocalData,
    commitRemoteFailures,
    dsthemePending,
    exportJob,
    isPresenting,
    pushToast,
    themeCodeOpen,
  ]);

  const currentSlide = selectedSlide;
  const themePreviewForTopbar = hasPreviewForDrawer && sourceResolved && effectiveResolved
    ? { source: sourceResolved.label, preview: effectiveResolved.label }
    : null;

  return (
    <div
      className="dp-app"
      onDragEnter={handleDragEnter}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={(event) => void handleDrop(event)}
    >
      <TopBar
        fileName={loadedDoc?.fileName ?? ''}
        hasDocument={Boolean(loadedDoc)}
        canPlay={canPlay}
        viewMode={viewMode}
        menuOpen={aux === 'file-menu'}
        themeTrayOpen={aux === 'theme-tray'}
        drawerOpen={aux === 'drawer'}
        exportOpen={aux === 'export'}
        issueCount={issues.length}
        syncNotice={syncNotice}
        needsReauthorization={needsReauthorization}
        reauthorizing={reloading}
        onReauthorize={handleReloadFromSettings}
        onToggleMenu={handleToggleFileMenu}
        onOpenFile={() => void handleOpenFile()}
        onOpenFolder={() => void handleOpenFolder()}
        onReload={() => void handleReload()}
        onOpenSample={handleOpenSample}
        onOpenHelp={handleShowHelp}
        onPlay={startPresentation}
        onOpenThemeTray={handleOpenThemeTray}
        onOpenDrawer={handleOpenDrawer}
        onOpenExport={handleOpenExport}
        onSetViewMode={(mode) => setViewMode(mode)}
        onShowIssues={handleShowIssues}
        workspaceDocuments={workspaceDocuments}
        recentWorkspaces={recentWorkspaceItems}
        showAssociateFolder={showAssociateFolder}
        onSelectWorkspaceDocument={(path) => void handleSelectWorkspaceDocument(path)}
        onAssociateFolder={() => void handleAssociateFolder()}
        onOpenRecentWorkspace={(id) => void handleOpenRecentWorkspace(id)}
        themePreview={themePreviewForTopbar}
      />

      <div className="dp-workspace">
        <main className="dp-main-area">
          {!loadedDoc ? (
            <EmptyState
              supportsFolderPicker={capabilities.directoryAccess}
              supportsAutoRefresh={capabilities.fileSystemAccess}
              onOpenFile={() => void handleOpenFile()}
              onOpenFolder={() => void handleOpenFolder()}
              onOpenSample={handleOpenSample}
              recentWorkspaces={recentWorkspaceItems}
              onOpenRecentWorkspace={(id) => void handleOpenRecentWorkspace(id)}
              onRemoveRecentWorkspace={(id) => void handleRemoveRecentWorkspace(id)}
            />
          ) : viewMode === 'grid' ? (
            <SlideGridView
              deck={deck!}
              theme={effectiveTheme!}
              baseWidth={baseDimensions.width}
              baseHeight={baseDimensions.height}
              renderEnv={renderEnv}
              currentSlideIndex={currentSlideIndexClamped}
              onSelectSlide={setCurrentSlideIndex}
              onOpenSlide={openSingle}
              onNavigateAnchor={handleNavigateAnchor}
            />
          ) : currentSlide && effectiveTheme ? (
            <SingleSlideView
              deck={deck!}
              slide={currentSlide}
              slideIndex={currentSlideIndexClamped}
              slideCount={slides.length}
              theme={effectiveTheme}
              baseWidth={baseDimensions.width}
              baseHeight={baseDimensions.height}
              renderEnv={renderEnv}
              onReturnToGrid={openGrid}
              onPrev={() => setCurrentSlideIndex((index) => Math.max(0, index - 1))}
              onNext={() => setCurrentSlideIndex((index) => Math.min(slides.length - 1, index + 1))}
              canPrev={currentSlideIndexClamped > 0}
              canNext={currentSlideIndexClamped < slides.length - 1}
              onNavigateAnchor={handleNavigateAnchor}
            />
          ) : (
            <div className="dp-loading-state">正在载入演示…</div>
          )}
        </main>

        {deck && effectiveTheme && prefetchSlides.length > 0 ? (
          <SlidePrefetch
            deck={deck}
            slides={prefetchSlides}
            theme={effectiveTheme}
            baseWidth={baseDimensions.width}
            baseHeight={baseDimensions.height}
            renderEnv={renderEnv}
          />
        ) : null}

        {aux === 'drawer' ? (
          <RightDrawer
            activeTab={drawerTab}
            onTabChange={handleDrawerTabChange}
            onClose={closeDrawer}
            themeDisabled={!deck}
          >
            {drawerTab === 'theme' ? (
              !deck ? (
                <div className="dp-drawer-placeholder">打开一份演示后即可编辑主题。</div>
              ) : !themeDraft && baseEffectiveResolved?.kind === 'custom' ? (
                <div className="dp-drawer-placeholder">正在准备主题编辑器…</div>
              ) : (
                <ThemeStudio
                  draft={themeDraft}
                  effectiveResolved={effectiveResolved!}
                  sourceResolved={sourceResolved!}
                  customThemes={customThemes}
                  importedThemeIds={provenanceRecords.map((record) => record.ownThemeId)}
                  errors={draftErrors}
                  hasPreview={hasPreviewForDrawer}
                  onDraftChange={handleThemeDraftChange}
                  onSave={handleSaveTheme}
                  onSaveAsNew={handleSaveThemeAsNew}
                  onDiscard={handleDiscardDraft}
                  onCopyBuiltin={handleCopyBuiltin}
                  onOpenCode={openThemeCode}
                  onRestoreSource={restoreSourceTheme}
                  onEditCustom={handleBeginEditCustom}
                  onPreviewCustom={handlePreviewCustom}
                  onExportTheme={handleExportTheme}
                  onDeleteTheme={handleDeleteTheme}
                  onImportJson={(file) => void handleImportJsonFile(file)}
                  onImportDstheme={(file) => void handleImportDsthemeFile(file)}
                />
              )
            ) : (
              <SettingsPanel
                fileName={loadedDoc?.fileName ?? ''}
                sourceKind={loadedDoc?.sourceKind ?? null}
                autoRefreshAvailable={hasAutoRefresh}
                autoRefreshError={syncError}
                permissionNotice={permissionNotice}
                needsReauthorization={needsReauthorization}
                onReauthorize={handleReloadFromSettings}
                lastSyncedAt={lastSyncedAt}
                reloading={reloading}
                allowDeepAutoscale={allowDeepAutoscale}
                onAllowDeepAutoscaleChange={setAllowDeepAutoscale}
                autoPresenter={autoPresenter}
                onAutoPresenterChange={setAutoPresenter}
                remoteResources={{
                  allowRemoteImages,
                  autoOfflinePrepare,
                  effectiveAllowRemoteImages,
                  effectiveAutoOfflinePrepare,
                  documentAllowOverride: currentDocumentOfflineOverrides?.allowRemoteImages,
                  documentAutoOverride: currentDocumentOfflineOverrides?.autoOfflinePrepare,
                  hasDocument: Boolean(deck),
                  offlineJob,
                  onAllowRemoteImagesChange: setAllowRemoteImages,
                  onAllowDocumentOverrideChange: handleAllowRemoteImagesOverrideChange,
                  onAutoOfflinePrepareChange: handleAutoOfflinePrepareChange,
                  onAutoDocumentOverrideChange: handleAutoOfflinePrepareOverrideChange,
                  onPrepareMissing: handlePrepareMissingRemoteImages,
                  onFetchRemoteResource: handleFetchRemoteResource,
                  onRemoveRemoteResource: (url) => void handleRemoveRemoteResource(url),
                }}
                issues={issues}
                preflight={preflight}
                reportRequested={reportRequested}
                canInstall={Boolean(installPrompt)}
                onInstall={() => void handleInstall()}
                onReload={handleReloadFromSettings}
                browserCapabilities={capabilities}
                recentWorkspaces={recentWorkspaceItems}
                onOpenRecentWorkspace={(id) => void handleOpenRecentWorkspace(id)}
                onRemoveRecentWorkspace={(id) => void handleRemoveRecentWorkspace(id)}
                localDataSummary={localDataSummary}
                onClearLocalData={() => void handleClearLocalData()}
                clearingLocalData={clearingLocalData}
              />
            )}
          </RightDrawer>
        ) : null}
      </div>

      {aux === 'theme-tray' && deck && sourceResolved && effectiveResolved ? (
        <ThemeTray
          sourceTheme={sourceResolved}
          effectiveTheme={effectiveResolved}
          hasPreview={hasPreview}
          customThemes={customThemes}
          onPreviewBuiltin={handlePreviewBuiltin}
          onPreviewCustom={handlePreviewCustom}
          onRestoreSource={handleRestoreSourceFromTray}
          onOpenEditor={handleOpenEditorFromTray}
          onClose={() => setAux(null)}
        />
      ) : null}

      {aux === 'export' && deck && effectiveTheme ? (
        <ExportPopover
          fileName={loadedDoc?.fileName ?? ''}
          slideCount={visible.length}
          assetCount={loadedDoc?.assets.length ?? 0}
          themeLabel={effectiveResolved?.label ?? ''}
          preflight={preflight}
          onClose={() => setAux(null)}
          onExportHtml={() => startExport('html')}
          onPrint={() => startExport('print')}
          busyKind={exportJob?.kind ?? null}
        />
      ) : null}

      {dsthemePending ? (
        <DsthemeImportModal
          report={dsthemePending.report}
          existingThemes={customThemes}
          existingThemeId={dsthemePending.existingThemeId}
          existingThemeName={dsthemePending.existingThemeName}
          onClose={() => setDsthemePending(null)}
          onConfirm={handleConfirmDsthemeImport}
        />
      ) : null}

      {themeCodeOpen && themeDraft && themeDraft.theme && deck && currentSlide ? (
        <ThemeCodeModal
          initialTheme={themeDraft.theme}
          mode={themeDraft.originalId ? 'edit' : 'create'}
          existingCustomThemes={customThemes}
          deck={deck}
          slide={currentSlide}
          renderEnv={renderEnv}
          baseWidth={baseDimensions.width}
          baseHeight={baseDimensions.height}
          onClose={handleOpenCodeFromModal}
          onApplyDraft={handleApplyCodeDraft}
          onSave={handleSaveCodeTheme}
          onSaveAsNew={handleSaveAsNewCodeTheme}
        />
      ) : null}

      {isPresenting && deck && effectiveTheme && presentSlide ? (
        <PresentOverlay
          deck={deck}
          slide={presentSlide}
          theme={effectiveTheme}
          buildStep={presentBuildStep}
          buildTotal={presentBuildTotal}
          visibleIndex={presentIndexSafe}
          visibleCount={visible.length}
          baseWidth={baseDimensions.width}
          baseHeight={baseDimensions.height}
          renderEnv={renderEnv}
          canPrev={presentIndexSafe > 0 || presentBuildStep > 0}
          canNext={presentBuildStep < presentBuildTotal || presentIndexSafe < visible.length - 1}
          onPrev={presentRetreat}
          onNext={presentAdvance}
          onFirst={presentFirst}
          onLast={presentLast}
          onExit={handleEndPresentation}
          onOpenPresenter={handleOpenPresenterWindow}
          onSwapScreens={() => {
            void performScreenSwap('audience');
          }}
          onFullscreenExitIntent={markFullscreenExitIntent}
          onNavigateAnchor={handleNavigateAnchor}
        />
      ) : null}

      {exportJob
        ? createPortal(
            <ExportStage
              key={exportJob.id}
              deck={exportJob.deck}
              slides={exportJob.slides}
              theme={exportJob.theme}
              baseWidth={exportJob.baseWidth}
              baseHeight={exportJob.baseHeight}
              renderEnv={exportRenderEnv}
              purpose={exportJob.kind}
              onReady={handleExportSlideReady}
            />,
            document.body,
          )
        : null}

      {offlineJob
        ? createPortal(
            <div
              className="dp-export-progress"
              role="dialog"
              aria-modal="true"
              aria-label="远程图片离线准备"
            >
              <div className="dp-export-progress-card">
                <span className="dp-spinner" aria-hidden="true" />
                <div>
                  <strong>正在离线准备远程图片…</strong>
                  <span>
                    {offlineJob.completed} / {offlineJob.total} 张
                    {offlineJob.failed > 0 ? ` · 失败 ${offlineJob.failed} 张` : ''}
                  </span>
                </div>
                <p>
                  {offlineJob.hosts.length > 0
                    ? `将访问远程图片主机：${offlineJob.hosts.join('、')}。`
                    : '不会访问远程主机。'}
                  下载结果只写入应用本地资源库，不会写入 Markdown 或用户目录。
                </p>
                {offlineJob.results.slice().reverse().find(
                  (item) => !item.ok && item.code !== 'aborted',
                )?.error ? (
                  <p className="dp-offline-progress-error">
                    {offlineJob.results
                      .slice()
                      .reverse()
                      .find((item) => !item.ok && item.code !== 'aborted')?.error}
                  </p>
                ) : null}
                <div className="dp-offline-progress-actions">
                  <button
                    type="button"
                    className="dp-button"
                    onClick={cancelOfflinePreparation}
                  >
                    取消离线准备
                  </button>
                </div>
              </div>
            </div>,
            document.body,
          )
        : null}

      {exportJob ? (
        <div className="dp-export-progress" role="status" aria-live="polite">
          <div className="dp-export-progress-card">
            <span className="dp-spinner" aria-hidden="true" />
            <div>
              <strong>
                {exportPhase === 'preparing'
                  ? '正在准备导出…'
                  : exportPhase === 'building'
                    ? '正在打包离线 HTML…'
                    : '正在准备打印…'}
              </strong>
              <span>
                {exportReadyCount} / {exportJob.slides.length} 张幻灯片已完成渲染
              </span>
            </div>
            <p>
              请保持此页面打开。{exportJob.kind === 'html'
                ? '完成后浏览器会下载 ZIP。'
                : '接下来会打开浏览器打印对话框。'}
            </p>
          </div>
        </div>
      ) : null}

      {pendingWorkspace ? (
        <WorkspaceChooserModal
          rootName={pendingWorkspace.scan.rootName}
          documents={pendingWorkspace.scan.documents}
          notice={pendingWorkspace.notice}
          onChoose={(entry) => void handleChoosePendingWorkspace(entry)}
          onClose={handleCancelPendingWorkspace}
        />
      ) : null}

      <input
        ref={fileInputRef}
        type="file"
        accept=".md,.markdown,.mdown,.mkd,text/markdown"
        hidden
        onChange={(event) => void handleFileInputChange(event)}
      />
      <input
        ref={folderInputRef}
        type="file"
        multiple
        hidden
        onChange={(event) => void handleFolderInputChange(event)}
      />

      {isDragging ? (
        <div className="dp-drop-overlay" aria-hidden="true">
          <div className="dp-drop-card">
            <strong>松开以打开</strong>
            <span>Markdown 文件，或含 Markdown 与相对资源的文件夹</span>
          </div>
        </div>
      ) : null}

      <div className="dp-toast-stack" role="status" aria-live="polite">
        {toasts.map((toast) => (
          <div className={`dp-toast dp-toast--${toast.tone}`} key={toast.id}>
            <span>{toast.message}</span>
            <button
              type="button"
              className="dp-toast-close"
              onClick={() =>
                setToasts((previous) => previous.filter((item) => item.id !== toast.id))
              }
              aria-label="关闭提示"
            >
              <X size={13} />
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}
