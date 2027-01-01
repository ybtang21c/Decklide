/**
 * Intrinsic media sizing for Deckset-compatible percentage modifiers.
 *
 * Deckset's `x%` modifier scales an image relative to the image's original
 * logical size, not relative to the layout box. On macOS a PNG/JPEG/WebP's
 * resolution metadata (DPI) is part of that original size: a 508×845 image at
 * 150 DPI is about 244×406 points at 100%, not 508×845. Browsers expose only
 * the pixel dimensions through HTMLImageElement, so the metadata must be read
 * from the image bytes before rendering.
 *
 * Raster formats with no usable resolution metadata use 72 DPI, which is the
 * same convention as the 1280×720 point slide coordinate system used by
 * Deckset. This module intentionally reads only the file header area and never
 * decodes pixels.
 */

export interface MediaIntrinsicInfo {
  /** Logical width at 100%, in CSS pixels / slide points. */
  width: number;
  /** Logical height at 100%, in CSS pixels / slide points. */
  height: number;
}

const MAX_METADATA_BYTES = 512 * 1024;
const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

interface PixelIntrinsic {
  pixelWidth: number;
  pixelHeight: number;
  dpiX?: number;
  dpiY?: number;
}

function isFinitePositive(value: number | undefined): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0;
}

function toIntrinsic(
  pixelWidth: number,
  pixelHeight: number,
  dpiX?: number,
  dpiY?: number,
): MediaIntrinsicInfo | undefined {
  if (!isFinitePositive(pixelWidth) || !isFinitePositive(pixelHeight)) {
    return undefined;
  }
  const x = isFinitePositive(dpiX) ? dpiX : 72;
  const y = isFinitePositive(dpiY) ? dpiY : x;
  return {
    width: (pixelWidth * 72) / x,
    height: (pixelHeight * 72) / y,
  };
}

function toIntrinsicFromPixels(info: PixelIntrinsic): MediaIntrinsicInfo | undefined {
  return toIntrinsic(info.pixelWidth, info.pixelHeight, info.dpiX, info.dpiY);
}

function hasPngSignature(bytes: Uint8Array): boolean {
  if (bytes.length < PNG_SIGNATURE.length) return false;
  return PNG_SIGNATURE.every((value, index) => bytes[index] === value);
}

function parsePng(bytes: Uint8Array, view: DataView): PixelIntrinsic | undefined {
  if (!hasPngSignature(bytes)) return undefined;
  let width = 0;
  let height = 0;
  let dpiX: number | undefined;
  let dpiY: number | undefined;
  let offset = 8;
  while (offset + 8 <= bytes.length) {
    const length = view.getUint32(offset);
    const typeStart = offset + 4;
    const type = String.fromCharCode(
      bytes[typeStart],
      bytes[typeStart + 1],
      bytes[typeStart + 2],
      bytes[typeStart + 3],
    );
    const dataStart = offset + 8;
    const dataEnd = dataStart + length;
    if (dataEnd + 4 > bytes.length) break;
    if (type === 'IHDR' && length >= 8) {
      width = view.getUint32(dataStart);
      height = view.getUint32(dataStart + 4);
    } else if (type === 'pHYs' && length >= 9) {
      const pixelsPerUnitX = view.getUint32(dataStart);
      const pixelsPerUnitY = view.getUint32(dataStart + 4);
      const unit = bytes[dataStart + 8];
      if (unit === 1 && pixelsPerUnitX > 0 && pixelsPerUnitY > 0) {
        dpiX = pixelsPerUnitX * 0.0254;
        dpiY = pixelsPerUnitY * 0.0254;
      }
    }
    offset = dataEnd + 4;
    if (type === 'IEND') break;
  }
  if (!width || !height) return undefined;
  return { pixelWidth: width, pixelHeight: height, dpiX, dpiY };
}

function isJpegSofMarker(marker: number): boolean {
  return (
    (marker >= 0xc0 && marker <= 0xc3) ||
    (marker >= 0xc5 && marker <= 0xc7) ||
    (marker >= 0xc9 && marker <= 0xcb) ||
    (marker >= 0xcd && marker <= 0xcf)
  );
}

function readExifRational(
  view: DataView,
  offset: number,
  littleEndian: boolean,
): number | undefined {
  if (offset + 8 > view.byteLength) return undefined;
  const numerator = view.getUint32(offset, littleEndian);
  const denominator = view.getUint32(offset + 4, littleEndian);
  if (!denominator) return undefined;
  return numerator / denominator;
}

interface ExifResolution {
  dpiX?: number;
  dpiY?: number;
}

function parseExifResolution(
  view: DataView,
  tiffStart: number,
  bytesLength: number,
): ExifResolution | undefined {
  if (tiffStart + 8 > bytesLength) return undefined;
  const byteOrder = view.getUint16(tiffStart);
  if (byteOrder !== 0x4949 && byteOrder !== 0x4d4d) return undefined;
  const littleEndian = byteOrder === 0x4949;
  if (view.getUint16(tiffStart + 2, littleEndian) !== 42) return undefined;
  const ifdRelative = view.getUint32(tiffStart + 4, littleEndian);
  if (!ifdRelative) return undefined;
  const ifdStart = tiffStart + ifdRelative;
  if (ifdStart + 2 > bytesLength) return undefined;
  const count = view.getUint16(ifdStart, littleEndian);
  let dpiX: number | undefined;
  let dpiY: number | undefined;
  let resolutionUnit = 2;
  for (let index = 0; index < count; index += 1) {
    const entry = ifdStart + 2 + index * 12;
    if (entry + 12 > bytesLength) break;
    const tag = view.getUint16(entry, littleEndian);
    const type = view.getUint16(entry + 2, littleEndian);
    const valueCount = view.getUint32(entry + 4, littleEndian);
    if (tag !== 0x011a && tag !== 0x011b && tag !== 0x0128) continue;
    if (tag === 0x0128) {
      if (type === 3 && valueCount >= 1) {
        resolutionUnit = view.getUint16(entry + 8, littleEndian);
      }
      continue;
    }
    if (type !== 5 || valueCount !== 1) continue;
    const valueOffset = view.getUint32(entry + 8, littleEndian);
    const value = readExifRational(
      view,
      tiffStart + valueOffset,
      littleEndian,
    );
    if (!isFinitePositive(value)) continue;
    if (tag === 0x011a) dpiX = value;
    if (tag === 0x011b) dpiY = value;
  }
  if (!isFinitePositive(dpiX) && !isFinitePositive(dpiY)) return undefined;
  const factor = resolutionUnit === 3 ? 2.54 : 1;
  return {
    dpiX: isFinitePositive(dpiX) ? dpiX * factor : undefined,
    dpiY: isFinitePositive(dpiY) ? dpiY * factor : undefined,
  };
}

function parseJpeg(bytes: Uint8Array, view: DataView): PixelIntrinsic | undefined {
  if (bytes.length < 4 || bytes[0] !== 0xff || bytes[1] !== 0xd8) return undefined;
  let width = 0;
  let height = 0;
  let jfifDpiX: number | undefined;
  let jfifDpiY: number | undefined;
  let exifDpi: ExifResolution | undefined;
  let offset = 2;

  while (offset + 1 < bytes.length) {
    if (bytes[offset] !== 0xff) {
      offset += 1;
      continue;
    }
    while (offset < bytes.length && bytes[offset] === 0xff) offset += 1;
    if (offset >= bytes.length) break;
    const marker = bytes[offset];
    offset += 1;
    if (marker === 0xd9 || marker === 0xda) break;
    if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) continue;
    if (offset + 2 > bytes.length) break;
    const length = view.getUint16(offset);
    if (length < 2) break;
    const dataStart = offset + 2;
    const dataEnd = offset + length;
    if (dataEnd > bytes.length) break;

    if (isJpegSofMarker(marker) && length >= 7) {
      height = view.getUint16(dataStart + 1);
      width = view.getUint16(dataStart + 3);
    } else if (
      marker === 0xe0 &&
      length >= 16 &&
      bytes[dataStart] === 0x4a &&
      bytes[dataStart + 1] === 0x46 &&
      bytes[dataStart + 2] === 0x49 &&
      bytes[dataStart + 3] === 0x46 &&
      bytes[dataStart + 4] === 0x00
    ) {
      const units = bytes[dataStart + 7];
      if (units === 1 || units === 2) {
        const densityX = view.getUint16(dataStart + 8);
        const densityY = view.getUint16(dataStart + 10);
        const factor = units === 2 ? 2.54 : 1;
        if (densityX > 0) jfifDpiX = densityX * factor;
        if (densityY > 0) jfifDpiY = densityY * factor;
      }
    } else if (
      marker === 0xe1 &&
      length >= 16 &&
      bytes[dataStart] === 0x45 &&
      bytes[dataStart + 1] === 0x78 &&
      bytes[dataStart + 2] === 0x69 &&
      bytes[dataStart + 3] === 0x66 &&
      bytes[dataStart + 4] === 0x00 &&
      bytes[dataStart + 5] === 0x00
    ) {
      exifDpi = parseExifResolution(view, dataStart + 6, bytes.length);
    }
    offset = dataEnd;
  }

  if (!width || !height) return undefined;
  const dpiX = jfifDpiX ?? exifDpi?.dpiX;
  const dpiY = jfifDpiY ?? exifDpi?.dpiY;
  return { pixelWidth: width, pixelHeight: height, dpiX, dpiY };
}

function parseGif(bytes: Uint8Array, view: DataView): PixelIntrinsic | undefined {
  if (bytes.length < 10) return undefined;
  const signature = String.fromCharCode(
    bytes[0],
    bytes[1],
    bytes[2],
    bytes[3],
    bytes[4],
    bytes[5],
  );
  if (signature !== 'GIF87a' && signature !== 'GIF89a') return undefined;
  const pixelWidth = view.getUint16(6, true);
  const pixelHeight = view.getUint16(8, true);
  return { pixelWidth, pixelHeight };
}

function parseWebpExif(
  view: DataView,
  dataStart: number,
  dataEnd: number,
  bytesLength: number,
): ExifResolution | undefined {
  if (dataEnd - dataStart < 8) return undefined;
  const hasExifHeader =
    dataEnd - dataStart >= 14 &&
    view.getUint32(dataStart) === 0x45786966 &&
    view.getUint16(dataStart + 4) === 0;
  const tiffStart = dataStart + (hasExifHeader ? 6 : 0);
  if (tiffStart + 8 > dataEnd) return undefined;
  return parseExifResolution(view, tiffStart, bytesLength);
}

function parseWebp(bytes: Uint8Array, view: DataView): PixelIntrinsic | undefined {
  if (bytes.length < 16) return undefined;
  if (
    String.fromCharCode(bytes[0], bytes[1], bytes[2], bytes[3]) !== 'RIFF' ||
    String.fromCharCode(bytes[8], bytes[9], bytes[10], bytes[11]) !== 'WEBP'
  ) {
    return undefined;
  }
  let width = 0;
  let height = 0;
  let exif: ExifResolution | undefined;
  let offset = 12;
  while (offset + 8 <= bytes.length) {
    const tag = String.fromCharCode(
      bytes[offset],
      bytes[offset + 1],
      bytes[offset + 2],
      bytes[offset + 3],
    );
    const size = view.getUint32(offset + 4, true);
    const dataStart = offset + 8;
    const dataEnd = dataStart + size;
    if (dataEnd > bytes.length) break;
    if (tag === 'VP8X' && size >= 10) {
      width =
        1 +
        (bytes[dataStart + 4] |
          (bytes[dataStart + 5] << 8) |
          (bytes[dataStart + 6] << 16));
      height =
        1 +
        (bytes[dataStart + 7] |
          (bytes[dataStart + 8] << 8) |
          (bytes[dataStart + 9] << 16));
    } else if (tag === 'VP8 ' && size >= 10) {
      if (
        bytes[dataStart + 3] === 0x9d &&
        bytes[dataStart + 4] === 0x01 &&
        bytes[dataStart + 5] === 0x2a
      ) {
        if (!width) width = view.getUint16(dataStart + 6, true) & 0x3fff;
        if (!height) height = view.getUint16(dataStart + 8, true) & 0x3fff;
      }
    } else if (tag === 'VP8L' && size >= 5 && bytes[dataStart] === 0x2f) {
      const bits =
        bytes[dataStart + 1] |
        (bytes[dataStart + 2] << 8) |
        (bytes[dataStart + 3] << 16) |
        (bytes[dataStart + 4] << 24);
      if (!width) width = 1 + (bits & 0x3fff);
      if (!height) height = 1 + ((bits >>> 14) & 0x3fff);
    } else if (tag === 'EXIF') {
      exif = parseWebpExif(view, dataStart, dataEnd, bytes.length);
    }
    offset = dataEnd + (size % 2);
  }
  if (!width || !height) return undefined;
  return { pixelWidth: width, pixelHeight: height, dpiX: exif?.dpiX, dpiY: exif?.dpiY };
}

function parseSvgLength(value: string | undefined): number | undefined {
  if (!value) return undefined;
  const match = /^\s*([+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?)\s*(px|pt|pc|in|cm|mm|q)?\s*$/i.exec(
    value,
  );
  if (!match) return undefined;
  const amount = Number(match[1]);
  if (!Number.isFinite(amount) || amount <= 0) return undefined;
  const unit = (match[2] ?? 'px').toLowerCase();
  const unitFactor: Record<string, number> = {
    px: 1,
    pt: 96 / 72,
    pc: 16,
    in: 96,
    cm: 96 / 2.54,
    mm: 96 / 25.4,
    q: 96 / 101.6,
  };
  const factor = unitFactor[unit];
  return factor ? amount * factor : undefined;
}

function parseSvgIntrinsicInfo(bytes: Uint8Array): MediaIntrinsicInfo | undefined {
  // The root tag is near the start for normal SVG files. Limit decoding so a
  // malformed or huge asset cannot force unnecessary text allocation.
  const head = new TextDecoder().decode(
    bytes.subarray(0, Math.min(bytes.length, 64 * 1024)),
  );
  const root = /<\s*svg\b([^>]*)>/i.exec(head);
  if (!root) return undefined;
  const attributes = new Map<string, string>();
  const attributePattern =
    /([A-Za-z_:][\w:.-]*)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+))/g;
  let found: RegExpExecArray | null;
  while ((found = attributePattern.exec(root[1])) !== null) {
    attributes.set(found[1].toLowerCase(), found[2] ?? found[3] ?? found[4] ?? '');
  }
  const width = parseSvgLength(attributes.get('width'));
  const height = parseSvgLength(attributes.get('height'));
  const viewBox = attributes
    .get('viewbox')
    ?.trim()
    .split(/[\s,]+/)
    .map((part) => Number(part));
  const viewBoxWidth =
    viewBox && viewBox.length === 4 && viewBox[2] > 0 ? viewBox[2] : undefined;
  const viewBoxHeight =
    viewBox && viewBox.length === 4 && viewBox[3] > 0 ? viewBox[3] : undefined;
  if (width && height) return { width, height };
  if (width && viewBoxWidth && viewBoxHeight) {
    return { width, height: (width * viewBoxHeight) / viewBoxWidth };
  }
  if (height && viewBoxWidth && viewBoxHeight) {
    return { width: (height * viewBoxWidth) / viewBoxHeight, height };
  }
  if (viewBoxWidth && viewBoxHeight) {
    return { width: viewBoxWidth, height: viewBoxHeight };
  }
  // CSS's replaced-element fallback for an SVG without intrinsic dimensions.
  return { width: 300, height: 150 };
}

/**
 * Parse the bytes of a known image. Raster formats are resolved to 72-DPI
 * logical points; SVG uses its intrinsic dimensions. AVIF, video and
 * unsupported signatures return undefined; callers fall back to the browser's
 * natural pixel size rather than blocking playback.
 */
export function parseImageIntrinsicInfo(
  bytes: Uint8Array,
): MediaIntrinsicInfo | undefined {
  if (bytes.length < 12) return undefined;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let pixels: PixelIntrinsic | undefined;
  if (hasPngSignature(bytes)) {
    pixels = parsePng(bytes, view);
  } else if (bytes[0] === 0xff && bytes[1] === 0xd8) {
    pixels = parseJpeg(bytes, view);
  } else if (
    bytes[0] === 0x47 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x38
  ) {
    pixels = parseGif(bytes, view);
  } else if (
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    pixels = parseWebp(bytes, view);
  }
  if (pixels) return toIntrinsicFromPixels(pixels);
  // SVG is text; a UTF-8 BOM or XML declaration may precede <svg>.
  const textProbe = new TextDecoder().decode(bytes.subarray(0, Math.min(bytes.length, 512))).trimStart();
  if (textProbe.startsWith('<') || textProbe.includes('<svg')) {
    return parseSvgIntrinsicInfo(bytes);
  }
  return undefined;
}

/** Read image resolution metadata without decoding pixel data. */
export async function readImageIntrinsicInfo(
  file: Blob,
): Promise<MediaIntrinsicInfo | undefined> {
  try {
    const head = new Uint8Array(
      await file.slice(0, MAX_METADATA_BYTES).arrayBuffer(),
    );
    return parseImageIntrinsicInfo(head);
  } catch {
    return undefined;
  }
}
