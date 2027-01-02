import { strToU8, zip } from 'fflate';
import type { AssetEntry } from '../files/fsAccess';
import type { Deck, Slide } from '../deck/types';
import type { DeckTheme } from '../themes/schema';
import { APP_VERSION, REQUIREMENTS_BASELINE } from '../appInfo';
import { getSlideBuildStepCount } from '../markdown/render';
import slidesCss from '../styles/slides.css?raw';

export interface HtmlExportOptions {
  deck: Deck;
  slides: Slide[];
  theme: DeckTheme;
  fileName: string;
  assets: AssetEntry[];
  stage: HTMLElement;
  baseWidth: number;
  baseHeight: number;
}

export interface HtmlExportResult {
  blob: Blob;
  fileName: string;
  byteLength: number;
  fileCount: number;
  fontCount: number;
  mediaCount: number;
}

interface FontFaceCandidate {
  family: string;
  cssText: string;
  baseUrl: string;
  urls: string[];
}

interface ExportCollector {
  files: Record<string, Uint8Array>;
  usedNames: Set<string>;
  urlToPath: Map<string, string>;
  pending: Map<string, Promise<string>>;
}

const URL_PATTERN = /url\(\s*(?:(["'])(.*?)\1|([^)]*))\s*\)/g;

const APP_LICENSE_FILES = ['LICENSE', 'NOTICE', 'THIRD_PARTY_NOTICES.md'];

const LICENSE_FILES = [
  'inter-OFL-1.1.txt',
  'source-serif-4-OFL-1.1.txt',
  'noto-sans-sc-OFL-1.1.txt',
  'noto-serif-sc-OFL-1.1.txt',
  'jetbrains-mono-OFL-1.1.txt',
  'mathjax-Apache-2.0.txt',
  'PDFJS-APACHE-2.0.txt',
  'PDFJS-CMAPS-LICENSE.txt',
  'PDFJS-FOXIT-FONTS-LICENSE.txt',
  'PDFJS-ICCS-LICENSE.txt',
  'PDFJS-WASM-THIRD-PARTY-NOTICES.txt',
  'ARIMO-OFL-1.1.txt',
  'README.txt',
];

function makeCollector(): ExportCollector {
  return {
    files: {},
    usedNames: new Set<string>(),
    urlToPath: new Map<string, string>(),
    pending: new Map<string, Promise<string>>(),
  };
}

function extractCssUrls(cssText: string): string[] {
  const urls: string[] = [];
  for (const match of cssText.matchAll(URL_PATTERN)) {
    const raw = (match[2] ?? match[3] ?? '').trim();
    if (raw) urls.push(raw);
  }
  return urls;
}

function sanitizeFileName(value: string, fallback = 'asset'): string {
  const cleaned = value
    .replace(/[\\/:*?"<>|\u0000-\u001f]/g, '_')
    .replace(/^\.+$/, '_')
    .trim()
    .slice(0, 140);
  return cleaned || fallback;
}

function encodePath(path: string): string {
  return path
    .split('/')
    .map((segment) => encodeURIComponent(segment))
    .join('/');
}

function splitExtension(name: string): [string, string] {
  const dot = name.lastIndexOf('.');
  if (dot <= 0) return [name, ''];
  return [name.slice(0, dot), name.slice(dot)];
}

function allocateUniquePath(
  collector: ExportCollector,
  folder: string,
  fileName: string,
): string {
  const [base, extension] = splitExtension(sanitizeFileName(fileName));
  let candidate = `${folder}/${base}${extension}`;
  let index = 2;
  while (collector.usedNames.has(candidate)) {
    candidate = `${folder}/${base}-${index}${extension}`;
    index += 1;
  }
  collector.usedNames.add(candidate);
  return candidate;
}

function addBinaryFile(
  collector: ExportCollector,
  folder: string,
  fileName: string,
  data: Uint8Array,
): string {
  const path = allocateUniquePath(collector, folder, fileName);
  collector.files[path] = data;
  return path;
}

function sameOriginAllowed(absoluteUrl: string): boolean {
  const url = new URL(absoluteUrl);
  if (url.protocol === 'http:' || url.protocol === 'https:') {
    return url.origin === window.location.origin;
  }
  return url.protocol === 'file:' || url.protocol === 'blob:';
}

async function localizeFontUrl(
  collector: ExportCollector,
  rawUrl: string,
  baseUrl: string,
  folder: string,
): Promise<string> {
  if (rawUrl.startsWith('data:')) return rawUrl;

  const absolute = new URL(rawUrl, baseUrl).href;
  const existing = collector.urlToPath.get(absolute);
  if (existing) return existing;
  const pending = collector.pending.get(absolute);
  if (pending) return pending;

  const task = (async () => {
    if (!sameOriginAllowed(absolute)) {
      throw new Error(`字体或资源不在本地：${absolute}`);
    }
    const response = await fetch(absolute, { cache: 'force-cache' });
    if (!response.ok) {
      throw new Error(`无法读取字体文件（${response.status}）：${absolute}`);
    }
    const data = new Uint8Array(await response.arrayBuffer());
    const url = new URL(absolute);
    let rawName = 'font.woff2';
    try {
      rawName = decodeURIComponent(url.pathname.split('/').pop() || rawName);
    } catch {
      rawName = url.pathname.split('/').pop() || rawName;
    }
    const path = addBinaryFile(collector, folder, rawName, data);
    const encoded = encodePath(path);
    collector.urlToPath.set(absolute, encoded);
    return encoded;
  })();

  collector.pending.set(absolute, task);
  try {
    return await task;
  } finally {
    collector.pending.delete(absolute);
  }
}

async function localizeCssUrls(
  collector: ExportCollector,
  cssText: string,
  baseUrl: string,
  folder: string,
): Promise<string> {
  const rawUrls = Array.from(
    new Set(
      extractCssUrls(cssText).filter((url) => !url.startsWith('data:')),
    ),
  );
  if (rawUrls.length === 0) return cssText;

  const localized = await Promise.all(
    rawUrls.map(async (rawUrl) => {
      const path = await localizeFontUrl(collector, rawUrl, baseUrl, folder);
      return [rawUrl, path] as const;
    }),
  );
  const replacements = new Map(localized);

  return cssText.replace(
    URL_PATTERN,
    (full: string, _quote: string | undefined, quoted: string | undefined, unquoted: string | undefined) => {
      const raw = (quoted ?? unquoted ?? '').trim();
      const replacement = replacements.get(raw);
      return replacement ? `url("${replacement}")` : full;
    },
  );
}

function familyFromRule(rule: CSSFontFaceRule): string {
  return rule.style
    .getPropertyValue('font-family')
    .replace(/["']/g, '')
    .split(',')[0]
    .trim();
}

function collectFontFaceCandidates(
  targetFamilies: Set<string>,
): FontFaceCandidate[] {
  const candidates: FontFaceCandidate[] = [];
  const visit = (rule: CSSRule, baseUrl: string): void => {
    if (
      typeof CSSFontFaceRule !== 'undefined' &&
      rule instanceof CSSFontFaceRule
    ) {
      let family = '';
      try {
        family = familyFromRule(rule);
      } catch {
        return;
      }
      if (targetFamilies.has(family)) {
        candidates.push({
          family,
          cssText: rule.cssText,
          baseUrl,
          urls: extractCssUrls(rule.cssText),
        });
      }
    }
    const children = (rule as CSSRule & { cssRules?: CSSRuleList }).cssRules;
    if (children) {
      for (const child of Array.from(children)) {
        visit(child, baseUrl);
      }
    }
  };

  for (const sheet of Array.from(document.styleSheets)) {
    let cssRules: CSSRuleList;
    try {
      cssRules = (sheet as CSSStyleSheet).cssRules;
    } catch {
      continue;
    }
    const baseUrl = sheet.href || document.baseURI;
    for (const rule of Array.from(cssRules)) {
      visit(rule, baseUrl);
    }
  }
  return candidates;
}

function collectLoadedResourceUrls(): Set<string> {
  return new Set(
    performance
      .getEntriesByType('resource')
      .map((entry) => (entry as PerformanceResourceTiming).name),
  );
}

async function collectThemeFontCss(
  theme: DeckTheme,
  collector: ExportCollector,
): Promise<string> {
  const families = new Set(Object.values(theme.fonts));
  const candidates = collectFontFaceCandidates(families);
  const loaded = collectLoadedResourceUrls();
  const includeAll = loaded.size === 0;

  const selected = candidates.filter((candidate) => {
    if (includeAll) return true;
    return candidate.urls.some((url) => {
      try {
        return loaded.has(new URL(url, candidate.baseUrl).href);
      } catch {
        return false;
      }
    });
  });

  const localized = await Promise.all(
    selected.map((candidate) =>
      localizeCssUrls(
        collector,
        candidate.cssText,
        candidate.baseUrl,
        'assets/fonts',
      ),
    ),
  );
  return localized.join('\n');
}

async function collectMathCss(collector: ExportCollector): Promise<string> {
  const styles = Array.from(document.querySelectorAll('style'))
    .filter((style) => style.id.startsWith('MJX'))
    .map((style) => style.textContent || '');
  const css = styles.join('\n');
  return localizeCssUrls(collector, css, document.baseURI, 'assets/math-fonts');
}

function captureSlideHtml(
  stage: HTMLElement,
  anchorTargets: Record<string, number>,
): string[] {
  return Array.from(stage.querySelectorAll<HTMLElement>('.ds-slide')).map(
    (slide) => {
      const clone = slide.cloneNode(true) as HTMLElement;
      clone.removeAttribute('data-overflow');
      clone.removeAttribute('data-slide-index');
      clone.removeAttribute('data-slide-id');
      // Rendered slide HTML stores only the anchor id because a page may move
      // without invalidating its prepared scene. The exported player is a
      // static snapshot, so materialise the current target slide index here.
      clone
        .querySelectorAll<HTMLAnchorElement>('a[data-ds-anchor-id]')
        .forEach((link) => {
          const anchorId = link.getAttribute('data-ds-anchor-id');
          if (!anchorId) return;
          const target = anchorTargets[anchorId];
          if (target !== undefined) {
            link.setAttribute('data-ds-anchor-target', String(target));
          }
        });
      // The HTML player starts each slide at build step 0 and applies its own
      // visibility state. Normalise the final-state capture so no hidden class
      // or inert attribute leaks into the export.
      clone
        .querySelectorAll<HTMLElement>('[data-ds-build-step]')
        .forEach((unit) => {
          unit.classList.remove('ds-build-hidden');
          unit.removeAttribute('inert');
        });
      clone
        .querySelectorAll<HTMLElement>('.ds-code-line--active')
        .forEach((line) => line.classList.remove('ds-code-line--active'));
      return clone.outerHTML;
    },
  );
}

function safeAssetSegments(asset: AssetEntry): string[] {
  const rawSegments = asset.path
    .replace(/\\/g, '/')
    .split('/')
    .filter((segment) => segment && segment !== '.');
  const segments = rawSegments.map((segment) =>
    segment === '..' ? '_parent' : sanitizeFileName(segment),
  );
  if (segments.length === 0) segments.push(sanitizeFileName(asset.name));
  return segments;
}

async function addUsedAssets(
  collector: ExportCollector,
  assets: AssetEntry[],
  slideHtml: string[],
): Promise<{ slideHtml: string[]; mediaCount: number }> {
  let nextHtml = [...slideHtml];
  let mediaCount = 0;

  for (const asset of assets) {
    // Failed PDFs and other unusable assets have no display URL; their visible
    // error placeholder is already part of the captured slide HTML.
    if (!asset.url) continue;
    if (!nextHtml.some((html) => html.includes(asset.url))) continue;
    const segments = safeAssetSegments(asset);
    const originalFileName = segments.pop() || sanitizeFileName(asset.name);
    // PDF pages are bundled as their rendered PNG, never as an original PDF
    // that would require a PDF viewer on the receiving device.
    const fileName = asset.exportFileName
      ? sanitizeFileName(asset.exportFileName)
      : originalFileName;
    const folderName = segments.length
      ? `assets/media/${segments.join('/')}`
      : 'assets/media';
    const path = allocateUniquePath(collector, folderName, fileName);
    const exportFile = asset.exportFile ?? asset.file;
    collector.files[path] = new Uint8Array(await exportFile.arrayBuffer());
    const encoded = encodePath(path);
    nextHtml = nextHtml.map((html) => html.split(asset.url).join(encoded));
    mediaCount += 1;
  }

  const leftovers = nextHtml.join('').match(/blob:[^"'\s)]+/g);
  if (leftovers && leftovers.length > 0) {
    throw new Error(
      '导出时发现无法映射的本地资源，请重新打开包含资源的文件夹后再试。',
    );
  }
  return { slideHtml: nextHtml, mediaCount };
}

function escapeHtml(value: string): string {
  return value.replace(
    /[&<>"']/g,
    (character) =>
      ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;',
      })[character] || character,
  );
}

function baseNameWithoutExtension(fileName: string): string {
  return fileName.replace(/\.(md|markdown)$/i, '');
}

const CSP = [
  "default-src 'none'",
  "img-src 'self' data: blob: file:",
  "media-src 'self' blob: file:",
  "font-src 'self' data: file:",
  "style-src 'unsafe-inline'",
  "script-src 'unsafe-inline'",
  "base-uri 'none'",
  "form-action 'none'",
  "frame-src 'none'",
  "connect-src 'none'",
  "object-src 'none'",
].join('; ');

const PLAYER_CSS = `
html, body {
  margin: 0;
  height: 100%;
  background: #0c0b0a;
  color: #f2eadf;
}
body {
  overflow: hidden;
  font-family: system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
}
button {
  font: inherit;
  color: inherit;
}
.export-player {
  position: fixed;
  inset: 0;
  display: flex;
  flex-direction: column;
}
.export-header {
  align-items: center;
  background: #13110f;
  border-bottom: 1px solid rgba(255, 255, 255, 0.07);
  color: rgba(242, 234, 223, 0.52);
  display: flex;
  flex-shrink: 0;
  font-size: 11px;
  gap: 12px;
  height: 42px;
  letter-spacing: 0.01em;
  padding: 0 17px;
}
.export-brand {
  color: #f3e9da;
  font-size: 12px;
  font-weight: 650;
  letter-spacing: 0.01em;
}
.export-brand span {
  color: #d79a50;
  font-size: 9px;
  font-weight: 650;
  letter-spacing: 0.13em;
  margin-left: 5px;
}
.export-title {
  color: rgba(242, 234, 223, 0.68);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.export-meta {
  color: rgba(242, 234, 223, 0.34);
  margin-left: auto;
  white-space: nowrap;
}
.export-main {
  flex: 1;
  min-height: 0;
  filter: saturate(0.98);
}
.export-viewport {
  height: 100%;
  padding: 20px 24px;
  position: relative;
}
.export-canvas {
  align-items: center;
  display: flex;
  height: 100%;
  justify-content: center;
  width: 100%;
}
.export-slide {
  align-items: center;
  display: none;
  height: 100%;
  justify-content: center;
  width: 100%;
}
.export-slide.is-active {
  display: flex;
}
.export-holder {
  flex: 0 0 auto;
  position: relative;
}
.export-holder .ds-slide {
  box-shadow: 0 28px 90px rgba(0, 0, 0, 0.55), 0 0 0 1px rgba(255, 255, 255, 0.07);
  left: 0;
  position: absolute;
  top: 0;
  transform-origin: top left;
}
.export-bar {
  align-items: center;
  background: #13110f;
  border-top: 1px solid rgba(255, 255, 255, 0.07);
  display: flex;
  flex-shrink: 0;
  gap: 9px;
  height: 64px;
  justify-content: center;
  padding: 0 17px;
  position: relative;
}
.export-nav {
  align-items: center;
  display: flex;
  gap: 7px;
}
.export-button {
  align-items: center;
  background: rgba(255, 255, 255, 0.055);
  border: 1px solid rgba(255, 255, 255, 0.1);
  border-radius: 9px;
  cursor: pointer;
  display: inline-flex;
  font-size: 12px;
  height: 35px;
  justify-content: center;
  min-width: 35px;
  padding: 0 11px;
}
.export-button:hover {
  background: rgba(255, 255, 255, 0.1);
}
.export-button:disabled {
  cursor: default;
  opacity: 0.28;
}
.export-button--wide {
  gap: 6px;
  padding: 0 13px;
}
.export-counter {
  color: rgba(242, 234, 223, 0.68);
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  font-size: 11px;
  min-width: 64px;
  text-align: center;
}
.export-build-counter {
  color: rgba(242, 234, 223, 0.48);
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  font-size: 10px;
  min-width: 78px;
  text-align: center;
}
.export-fullscreen {
  position: absolute;
  right: 17px;
}
.export-hint {
  color: rgba(242, 234, 223, 0.28);
  font-size: 10px;
  margin-left: 16px;
  white-space: nowrap;
}
.export-slide .ds-slide {
  --font-ui: var(--ds-text-font);
  --font-mono: var(--ds-code-font);
}
.export-slide .ds-slide[data-overflow]::after {
  display: none !important;
}
html:fullscreen .export-header {
  display: none;
}
@media (max-width: 760px) {
  .export-hint,
  .export-meta {
    display: none;
  }
  .export-viewport {
    padding: 12px;
  }
  .export-header {
    height: 36px;
    padding: 0 11px;
  }
  .export-bar {
    height: 56px;
    padding: 0 10px;
  }
  .export-fullscreen {
    right: 10px;
  }
}
`;

const PLAYER_SCRIPT = `
(function () {
  var slides = Array.prototype.slice.call(document.querySelectorAll('.export-slide'));
  if (!slides.length) return;
  var counter = document.getElementById('export-counter');
  var buildCounter = document.getElementById('export-build-counter');
  var prevButton = document.getElementById('export-prev');
  var nextButton = document.getElementById('export-next');
  var fullscreenButton = document.getElementById('export-fullscreen');
  var canvas = document.getElementById('export-canvas');
  var current = 0;
  var currentBuildStep = 0;

  function buildTotal(slide) {
    if (!slide) return 0;
    var value = Number(slide.getAttribute('data-build-total'));
    return isFinite(value) && value > 0 ? Math.floor(value) : 0;
  }

  function activeLineSet(spec, lineCount) {
    var active = {};
    if (!spec) return active;
    if (spec.mode === 'all') {
      for (var line = 1; line <= lineCount; line += 1) active[line] = true;
      return active;
    }
    if (spec.mode !== 'lines' || !Array.isArray(spec.ranges)) return active;
    spec.ranges.forEach(function (range) {
      var start = Math.max(1, range.start);
      var end = Math.min(lineCount, range.end);
      for (var line = start; line <= end; line += 1) active[line] = true;
    });
    return active;
  }

  function codeStateIndex(specs, extraSteps, buildStep, total) {
    if (!specs.length) return 0;
    if (buildStep >= total) return specs.length - 1;
    var index = 0;
    for (var i = 0; i < extraSteps.length; i += 1) {
      if (extraSteps[i] <= buildStep) index += 1;
    }
    return Math.max(0, Math.min(specs.length - 1, index));
  }

  function applyBuildState(slide, buildStep) {
    if (!slide) return;
    var total = buildTotal(slide);
    var units = slide.querySelectorAll('[data-ds-build-step]');
    Array.prototype.forEach.call(units, function (unit) {
      var rawStep = unit.getAttribute('data-ds-build-step');
      var step = rawStep === null ? NaN : Number(rawStep);
      var hidden = isFinite(step) && step > buildStep;
      unit.classList.toggle('ds-build-hidden', hidden);
      if (hidden) {
        unit.setAttribute('inert', '');
        Array.prototype.forEach.call(unit.querySelectorAll('video, audio'), function (media) {
          if (typeof media.pause === 'function') media.pause();
        });
      } else {
        unit.removeAttribute('inert');
      }
    });

    var codeBlocks = slide.querySelectorAll('pre[data-ds-code-specs]');
    Array.prototype.forEach.call(codeBlocks, function (pre) {
      var specs = [];
      var extraSteps = [];
      try {
        specs = JSON.parse(pre.getAttribute('data-ds-code-specs') || '[]');
        extraSteps = JSON.parse(pre.getAttribute('data-ds-code-extra-steps') || '[]');
      } catch (error) {
        return;
      }
      if (!Array.isArray(specs) || !specs.length) return;
      if (!Array.isArray(extraSteps)) extraSteps = [];
      var index = codeStateIndex(specs, extraSteps, buildStep, total);
      var lines = pre.querySelectorAll('.ds-code-line');
      var active = activeLineSet(specs[index], lines.length);
      Array.prototype.forEach.call(lines, function (line, lineIndex) {
        line.classList.toggle('ds-code-line--active', Boolean(active[lineIndex + 1]));
      });
    });
  }

  function fit() {
    var activeSlide = slides[current];
    if (!activeSlide || !canvas) return;
    var holder = activeSlide.querySelector('.export-holder');
    var slide = activeSlide.querySelector('.ds-slide');
    if (!holder || !slide) return;
    var baseWidth = Number(holder.getAttribute('data-base-width')) || 1280;
    var baseHeight = Number(holder.getAttribute('data-base-height')) || 720;
    var scale = Math.min(canvas.clientWidth / baseWidth, canvas.clientHeight / baseHeight);
    if (!isFinite(scale) || scale <= 0) scale = 0.1;
    slide.style.transform = 'scale(' + scale + ')';
    holder.style.width = baseWidth * scale + 'px';
    holder.style.height = baseHeight * scale + 'px';
  }

  function updateControls() {
    var total = buildTotal(slides[current]);
    if (counter) counter.textContent = (current + 1) + ' / ' + slides.length;
    if (buildCounter) {
      buildCounter.textContent = total > 0 ? '构建 ' + currentBuildStep + ' / ' + total : '';
    }
    if (prevButton) prevButton.disabled = current === 0 && currentBuildStep === 0;
    if (nextButton) {
      nextButton.disabled = current === slides.length - 1 && currentBuildStep >= total;
    }
  }

  function show(index, buildStep) {
    current = Math.max(0, Math.min(slides.length - 1, index));
    var total = buildTotal(slides[current]);
    currentBuildStep = Math.max(0, Math.min(total, Number(buildStep) || 0));
    slides.forEach(function (slide, slideIndex) {
      var active = slideIndex === current;
      slide.classList.toggle('is-active', active);
      slide.setAttribute('aria-hidden', active ? 'false' : 'true');
    });
    applyBuildState(slides[current], currentBuildStep);
    updateControls();
    requestAnimationFrame(fit);
  }

  function next() {
    var total = buildTotal(slides[current]);
    if (currentBuildStep < total) {
      show(current, currentBuildStep + 1);
    } else if (current < slides.length - 1) {
      show(current + 1, 0);
    }
  }
  function prev() {
    if (currentBuildStep > 0) {
      show(current, currentBuildStep - 1);
    } else if (current > 0) {
      show(current - 1, buildTotal(slides[current - 1]));
    }
  }

  function toggleFullscreen() {
    if (!document.fullscreenEnabled) return;
    if (document.fullscreenElement) {
      document.exitFullscreen().catch(function () {});
    } else {
      document.documentElement.requestFullscreen().catch(function () {});
    }
  }

  if (prevButton) prevButton.addEventListener('click', prev);
  if (nextButton) nextButton.addEventListener('click', next);

  document.addEventListener('click', function (event) {
    var target = event.target;
    if (!target || !target.closest) return;
    var link = target.closest('a[data-ds-anchor-target]');
    if (!link) return;
    var targetSlideIndex = Number(link.getAttribute('data-ds-anchor-target'));
    if (!isFinite(targetSlideIndex)) return;
    var destination = -1;
    slides.forEach(function (slide, index) {
      if (slide.getAttribute('data-slide-index') === String(targetSlideIndex)) {
        destination = index;
      }
    });
    if (destination < 0) return;
    event.preventDefault();
    show(destination, 0);
  });
  if (fullscreenButton) {
    if (!document.documentElement.requestFullscreen) {
      fullscreenButton.hidden = true;
    } else {
      fullscreenButton.addEventListener('click', toggleFullscreen);
    }
  }

  document.addEventListener('fullscreenchange', function () {
    if (fullscreenButton) {
      fullscreenButton.textContent = document.fullscreenElement ? '退出全屏' : '全屏';
    }
    requestAnimationFrame(fit);
  });

  document.addEventListener('keydown', function (event) {
    if (event.metaKey || event.ctrlKey || event.altKey) return;
    var key = event.key;
    var target = event.target;
    if (target && target.closest && target.closest('video, audio, input, textarea, select, a')) return;
    if (target && target.closest && target.closest('button') && (key === ' ' || key === 'Spacebar')) return;
    if (event.shiftKey && (key === ' ' || key === 'Spacebar')) {
      event.preventDefault();
      prev();
    } else if (key === 'ArrowRight' || key === 'ArrowDown' || key === 'PageDown' || key === ' ' || key === 'Spacebar') {
      event.preventDefault();
      next();
    } else if (key === 'ArrowLeft' || key === 'ArrowUp' || key === 'PageUp' || key === 'Backspace') {
      event.preventDefault();
      prev();
    } else if (key === 'Home') {
      event.preventDefault();
      show(0, 0);
    } else if (key === 'End') {
      event.preventDefault();
      show(slides.length - 1, buildTotal(slides[slides.length - 1]));
    } else if (key === 'f' || key === 'F') {
      event.preventDefault();
      toggleFullscreen();
    }
  });

  window.addEventListener('resize', function () {
    requestAnimationFrame(fit);
  });
  window.addEventListener('orientationchange', function () {
    requestAnimationFrame(fit);
  });
  document.addEventListener('dblclick', function (event) {
    if (
      event.target &&
      event.target.closest &&
      event.target.closest('.ds-slide') &&
      !event.target.closest('a')
    ) {
      toggleFullscreen();
    }
  });

  show(0, 0);
  if (document.fonts && document.fonts.ready) {
    document.fonts.ready.then(function () {
      requestAnimationFrame(fit);
    }).catch(function () {});
  }
})();
`;

function buildPlayerHtml(
  options: HtmlExportOptions,
  slideHtml: string[],
  css: string,
  themeName: string,
): string {
  const deckTitle =
    options.deck.settings.title?.trim() ||
    options.slides[0]?.title ||
    baseNameWithoutExtension(options.fileName);
  const lang = options.deck.settings.language || 'und';
  const visibleCount = slideHtml.length;
  const buildTotals = options.slides.map((slide) =>
    getSlideBuildStepCount(
      slide.renderBody ?? slide.body,
      slide.settings.builds ?? options.deck.settings.builds,
      slide.settings.buildLists ?? options.deck.settings.buildLists,
    ),
  );

  const slideMarkup = slideHtml
    .map((html, index) => {
      const slide = options.slides[index];
      const title = slide?.title || `第 ${index + 1} 页`;
      return `<section class="export-slide${index === 0 ? ' is-active' : ''}" data-index="${index}" data-slide-index="${slide?.index ?? index}" data-build-total="${buildTotals[index] ?? 0}" aria-label="${escapeHtml(title)}" aria-roledescription="幻灯片" aria-hidden="${index === 0 ? 'false' : 'true'}"><div class="export-holder" data-base-width="${options.baseWidth}" data-base-height="${options.baseHeight}">${html}</div></section>`;
    })
    .join('\n');

  return `<!doctype html>
<html lang="${escapeHtml(lang)}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="dark">
<meta name="generator" content="Decklide ${APP_VERSION}">
<meta name="description" content="由 Decklide 导出的离线演示">
<meta name="deckup-theme" content="${escapeHtml(themeName)}">
<meta http-equiv="Content-Security-Policy" content="${escapeHtml(CSP)}">
<title>${escapeHtml(deckTitle)} — Decklide</title>
<style>
${css}
</style>
</head>
<body>
<div class="export-player">
  <header class="export-header">
    <div class="export-brand">Decklide<span>OFFLINE</span></div>
    <div class="export-title">${escapeHtml(baseNameWithoutExtension(options.fileName))}</div>
    <div class="export-meta">${escapeHtml(themeName)} · ${visibleCount} 张</div>
  </header>
  <main class="export-main">
    <div class="export-viewport">
      <div class="export-canvas" id="export-canvas">
${slideMarkup}
      </div>
    </div>
  </main>
  <footer class="export-bar">
    <div class="export-nav">
      <button type="button" class="export-button" id="export-prev" aria-label="上一页" title="上一页（←）">←</button>
      <span class="export-counter" id="export-counter" aria-live="polite">1 / ${visibleCount}</span>
      <span class="export-build-counter" id="export-build-counter" aria-live="polite"></span>
      <button type="button" class="export-button" id="export-next" aria-label="下一页" title="下一页（→ 或构建）">→</button>
    </div>
    <span class="export-hint">← / → 翻页或构建 · Home / End · F 全屏</span>
    <button type="button" class="export-button export-button--wide export-fullscreen" id="export-fullscreen">全屏</button>
  </footer>
</div>
<noscript>这个离线演示需要启用 JavaScript 才能翻页。</noscript>
<script>
${PLAYER_SCRIPT}
</script>
</body>
</html>`;
}

function zipAsync(files: Record<string, Uint8Array>): Promise<Uint8Array> {
  return new Promise((resolve, reject) => {
    zip(files, { level: 6 }, (error, data) => {
      if (error) reject(error);
      else resolve(data);
    });
  });
}

export async function buildHtmlExport(
  options: HtmlExportOptions,
): Promise<HtmlExportResult> {
  const collector = makeCollector();

  const captured = captureSlideHtml(options.stage, options.deck.anchorTargets);
  if (captured.length !== options.slides.length) {
    throw new Error('导出预览未完成，请稍后重试。');
  }

  const assetResult = await addUsedAssets(
    collector,
    options.assets,
    captured,
  );

  const themeFontCss = await collectThemeFontCss(options.theme, collector);
  const mathCss = await collectMathCss(collector);
  const themeName = options.theme.name;
  const css = [
    themeFontCss,
    slidesCss,
    mathCss,
    PLAYER_CSS,
  ].join('\n\n');

  const html = buildPlayerHtml(
    options,
    assetResult.slideHtml,
    css,
    themeName,
  );

  const files: Record<string, Uint8Array> = {
    'index.html': strToU8(html),
    'theme.json': strToU8(`${JSON.stringify(options.theme, null, 2)}\n`),
    'README.txt': strToU8(
      [
        `Decklide HTML 导出（v${APP_VERSION}，需求基线 v${REQUIREMENTS_BASELINE}）`,
        `源文件：${options.fileName}`,
        `主题：${themeName}`,
        `幻灯片：${assetResult.slideHtml.length} 张（隐藏页与演讲者备注已排除）`,
        '',
        '使用方式：完整解压本 ZIP 后，直接用浏览器打开 index.html；无需联网、账号或产品服务器。',
        '播放器支持 ←/→、PageUp/PageDown、空格、Shift+空格、Home/End 翻页与构建步骤，F 或双击幻灯片切换全屏。',
        '文档内锚点链接可在播放器中跨页跳转；未解析或重复锚点的链接不可用。',
        '数学公式已预渲染为 MathJax CHTML，并随包附带所需 MathJax 字体。',
        '本机/导入字体不会随包附带；目标设备缺少字体时使用主题内置回退。',
        'licenses/ 目录包含随包字体、MathJax 与 PDF 图片渲染数据的许可证文本（OFL-1.1 / Apache-2.0 等）。',
        '根目录 LICENSE/NOTICE 包含 Decklide 应用代码的 Apache-2.0 许可与版权声明；THIRD_PARTY_NOTICES.md 列出直接依赖许可。',
        '已缓存的远程图片会随包携带；未缓存或未本地化的远程图片以占位和警告呈现，不会在导出时自动请求网络。',
        '本地视频（浏览器可解码的格式）会随包携带；导出为 PDF/打印时视频使用静态回退。',
        '本地 PDF 图片只内嵌第一页渲染图（PNG），不依赖接收方的 PDF 插件、源 PDF 文件或设备字体。',
        'HTML 播放器支持普通 builds、build-lists 与代码高亮的逐步前进/后退；构建只切换可见性，不重新排版。',
        'PDF 请使用应用内“打印 / 保存为 PDF”。',
        '',
      ].join('\n'),
    ),
  };
  for (const [name, data] of Object.entries(collector.files)) {
    files[name] = data;
  }

  const base = import.meta.env.BASE_URL || '/';
  for (const licenseFile of LICENSE_FILES) {
    const response = await fetch(`${base}licenses/${licenseFile}`, {
      cache: 'force-cache',
    });
    if (!response.ok) {
      throw new Error(`无法读取许可证文件：licenses/${licenseFile}`);
    }
    files[`licenses/${licenseFile}`] = new Uint8Array(
      await response.arrayBuffer(),
    );
  }

  for (const noticeFile of APP_LICENSE_FILES) {
    const response = await fetch(`${base}${noticeFile}`, {
      cache: 'force-cache',
    });
    if (!response.ok) {
      throw new Error(`无法读取应用许可/声明文件：${noticeFile}`);
    }
    files[noticeFile] = new Uint8Array(await response.arrayBuffer());
  }

  const zipped = await zipAsync(files);
  const blob = new Blob([zipped as BlobPart], { type: 'application/zip' });
  const baseName = baseNameWithoutExtension(options.fileName) || 'deck';
  return {
    blob,
    fileName: `${baseName}-html.zip`,
    byteLength: zipped.byteLength,
    fileCount: Object.keys(files).length,
    fontCount: Object.keys(collector.files).filter((name) =>
      name.startsWith('assets/fonts/') || name.startsWith('assets/math-fonts/'),
    ).length,
    mediaCount: assetResult.mediaCount,
  };
}
