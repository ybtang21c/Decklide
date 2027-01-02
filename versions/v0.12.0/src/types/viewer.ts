import type { DeckWarning } from '../deck/types';
import type { DeckTheme } from '../themes/schema';

export type ViewMode = 'grid' | 'single';
export type DrawerTab = 'theme' | 'settings';
export type AuxPanel = 'file-menu' | 'theme-tray' | 'drawer' | 'export' | null;
export type SourceKind = 'file' | 'folder' | 'input-file' | 'input-folder' | 'sample';

export interface ViewerIssue extends DeckWarning {
  origin?: 'deck' | 'theme' | 'render' | 'runtime';
}

export interface SyncNotice {
  tone: 'warning' | 'error';
  text: string;
}

export interface ThemeDraft {
  theme: DeckTheme;
  baselineTheme: DeckTheme;
  /** Existing custom-theme id being edited, or null when creating a new theme. */
  originalId: string | null;
  /** Name used by the document when editing started; used for rename warnings. */
  originalName: string | null;
  mode: 'edit' | 'create';
}

export type OfflineReadiness = 'ready' | 'needs-network' | 'error';
export type RemoteResourceStatus = 'cached' | 'needs-network' | 'failed';

export interface RemoteResourceReport {
  url: string;
  kind: 'image' | 'video';
  slides: number[];
  status: RemoteResourceStatus;
  error?: string;
  size?: number;
  fetchedAt?: number;
}

export interface OfflineSlideReport {
  slideIndex: number;
  title: string;
  hidden: boolean;
  status: OfflineReadiness;
  missingLocal: string[];
  remoteImages: Array<{
    url: string;
    status: RemoteResourceStatus;
    error?: string;
  }>;
  remoteVideos: number;
  errors: string[];
}

export interface OfflineJobProgress {
  purpose: 'manual' | 'presentation' | 'export';
  urls: string[];
  total: number;
  completed: number;
  failed: number;
  hosts: string[];
}

export interface PreflightPdfReport {
  path: string;
  name: string;
  /** Page count when it could be read; failures such as encryption may not have one. */
  pageCount?: number;
  status: 'ready' | 'failed' | 'missing';
  error?: string;
}

export interface PreflightSummary {
  localMissing: number;
  /** Remote images without a validated local-library entry (needs network). */
  remoteImages: number;
  remoteVideos: number;
  otherWarnings: number;
  assets: number;
  remoteImagesTotal: number;
  remoteImagesCached: number;
  remoteImagesFailed: number;
  remoteCacheBytes: number;
  remoteCacheError: string | null;
  offlineStatus: OfflineReadiness;
  remoteResources: RemoteResourceReport[];
  slides: OfflineSlideReport[];
  /** Referenced local PDF image assets and their first-page render state. */
  pdfAssets: PreflightPdfReport[];
  checkedAt?: number;
}
