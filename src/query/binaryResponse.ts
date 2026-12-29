import type { ResponseHeader } from '../api/sendRequest';
import { headerOf } from './mapResponse';

// Image media types browsers render directly in <img>. Other image/* types such as GeoTIFF
// (image/tiff) are handled as binary downloads instead.
const RENDERABLE_IMAGE_TYPES = new Set([
  'image/png',
  'image/jpeg',
  'image/jpg',
  'image/webp',
  'image/gif',
  'image/avif',
  'image/bmp',
  'image/svg+xml',
  'image/x-icon',
  'image/vnd.microsoft.icon',
]);

interface FormatSpec {
  label: string;
  extension: string;
}

// Known binary media types returned by OGC API, meteorological, and geospatial services.
const BINARY_MEDIA_TYPES: Readonly<Record<string, FormatSpec>> = {
  'application/x-netcdf': { label: 'NetCDF', extension: 'nc' },
  'application/netcdf': { label: 'NetCDF', extension: 'nc' },
  'application/x-netcdf4': { label: 'NetCDF-4', extension: 'nc' },
  'application/netcdf4': { label: 'NetCDF-4', extension: 'nc' },
  'application/grib': { label: 'GRIB', extension: 'grib2' },
  'application/x-grib': { label: 'GRIB', extension: 'grib2' },
  'application/grib2': { label: 'GRIB2', extension: 'grib2' },
  'application/x-grib2': { label: 'GRIB2', extension: 'grib2' },
  'application/wmo-grib': { label: 'GRIB', extension: 'grib2' },
  'application/vnd.wmo.grib': { label: 'GRIB', extension: 'grib2' },
  'application/bufr': { label: 'BUFR', extension: 'bufr' },
  'application/x-bufr': { label: 'BUFR', extension: 'bufr' },
  'application/wmo-bufr': { label: 'BUFR', extension: 'bufr' },
  'image/tiff': { label: 'TIFF', extension: 'tif' },
  'image/tiff-fx': { label: 'TIFF', extension: 'tif' },
  'image/x-tiff': { label: 'TIFF', extension: 'tif' },
  'image/geotiff': { label: 'GeoTIFF', extension: 'tif' },
  'application/geotiff': { label: 'GeoTIFF', extension: 'tif' },
  'image/jp2': { label: 'JPEG 2000', extension: 'jp2' },
  'image/jpx': { label: 'JPEG 2000', extension: 'jpx' },
  'application/x-hdf': { label: 'HDF', extension: 'hdf' },
  'application/x-hdf5': { label: 'HDF5', extension: 'h5' },
  'application/hdf5': { label: 'HDF5', extension: 'h5' },
  'application/geopackage+sqlite3': { label: 'GeoPackage', extension: 'gpkg' },
  'application/vnd.sqlite3': { label: 'SQLite', extension: 'sqlite' },
  'application/x-sqlite3': { label: 'SQLite', extension: 'sqlite' },
  'application/vnd.apache.parquet': { label: 'Parquet', extension: 'parquet' },
  'application/parquet': { label: 'Parquet', extension: 'parquet' },
  'application/x-parquet': { label: 'Parquet', extension: 'parquet' },
  'application/flatgeobuf': { label: 'FlatGeobuf', extension: 'fgb' },
  'application/protobuf': { label: 'Protocol Buffers', extension: 'pbf' },
  'application/x-protobuf': { label: 'Protocol Buffers', extension: 'pbf' },
  'application/vnd.mapbox-vector-tile': { label: 'Mapbox Vector Tile', extension: 'mvt' },
  'application/cbor': { label: 'CBOR', extension: 'cbor' },
  'application/zip': { label: 'ZIP', extension: 'zip' },
  'application/x-zip-compressed': { label: 'ZIP', extension: 'zip' },
  'application/gzip': { label: 'gzip', extension: 'gz' },
  'application/x-gzip': { label: 'gzip', extension: 'gz' },
  'application/x-tar': { label: 'tar', extension: 'tar' },
  'application/zstd': { label: 'Zstandard', extension: 'zst' },
  'application/x-bzip2': { label: 'bzip2', extension: 'bz2' },
  'application/x-xz': { label: 'XZ', extension: 'xz' },
  'application/pdf': { label: 'PDF', extension: 'pdf' },
  'application/vnd.shp': { label: 'Shapefile', extension: 'shp' },
  'application/vnd.google-earth.kmz': { label: 'KMZ', extension: 'kmz' },
  'application/octet-stream': { label: '', extension: 'bin' },
  'application/binary': { label: '', extension: 'bin' },
  'application/x-binary': { label: '', extension: 'bin' },
};

const BINARY_TYPE_PREFIXES = ['audio/', 'video/', 'font/'];

export interface BinaryResponse {
  // blob: URL created with application/octet-stream so opening it never renders active content
  url: string;
  // Suggested download filename (from Content-Disposition or derived from URL and format)
  filename: string;
  // Normalized media type without parameters, or '' when none was sent
  mediaType: string;
  // Recognized format name (e.g. 'NetCDF', 'GRIB2', 'GeoTIFF'), or null when generic/unknown
  format: string | null;
  // Body size in bytes
  sizeBytes: number;
}

export function mediaTypeOf(contentType: string): string {
  return contentType.split(';')[0].trim().toLowerCase();
}

export function isRenderableImageType(contentType: string): boolean {
  return RENDERABLE_IMAGE_TYPES.has(mediaTypeOf(contentType));
}

export function isBinaryMediaType(contentType: string): boolean {
  const type = mediaTypeOf(contentType);
  if (!type) return false;
  if (type in BINARY_MEDIA_TYPES) return true;
  if (BINARY_TYPE_PREFIXES.some(prefix => type.startsWith(prefix))) return true;
  // Any non-renderable image/* (e.g. image/tiff, image/jp2) falls through to binary download
  if (type.startsWith('image/') && !RENDERABLE_IMAGE_TYPES.has(type)) return true;
  return false;
}

const matchesBytes = (bytes: Uint8Array, signature: readonly number[]): boolean =>
  bytes.length >= signature.length && signature.every((byte, i) => bytes[i] === byte);

const asciiAt = (bytes: Uint8Array, offset: number, length: number): string =>
  bytes.length >= offset + length ? String.fromCharCode(...bytes.subarray(offset, offset + length)) : '';

// Sniffs common scientific/geospatial binary file signatures from the leading bytes.
export function sniffBinaryFormat(bytes: Uint8Array): FormatSpec | null {
  if (bytes.length < 4) return null;
  // NetCDF classic (CDF\x01), 64-bit offset (CDF\x02), CDF-5 (CDF\x05)
  if (asciiAt(bytes, 0, 3) === 'CDF' && (bytes[3] === 1 || bytes[3] === 2 || bytes[3] === 5)) {
    return { label: 'NetCDF', extension: 'nc' };
  }
  // HDF5 / NetCDF-4: 89 48 44 46 0d 0a 1a 0a
  if (matchesBytes(bytes, [0x89, 0x48, 0x44, 0x46, 0x0d, 0x0a, 0x1a, 0x0a])) {
    return { label: 'HDF5', extension: 'h5' };
  }
  // GRIB (byte 7 holds the edition number: 1 or 2)
  if (asciiAt(bytes, 0, 4) === 'GRIB') {
    if (bytes.length >= 8 && bytes[7] === 2) return { label: 'GRIB2', extension: 'grib2' };
    if (bytes.length >= 8 && bytes[7] === 1) return { label: 'GRIB', extension: 'grib' };
    return { label: 'GRIB', extension: 'grib2' };
  }
  // WMO BUFR
  if (asciiAt(bytes, 0, 4) === 'BUFR') {
    return { label: 'BUFR', extension: 'bufr' };
  }
  // TIFF / GeoTIFF / BigTIFF (little-endian II*\0 / II+\0, big-endian MM\0* / MM\0+)
  if (
    matchesBytes(bytes, [0x49, 0x49, 0x2a, 0x00]) ||
    matchesBytes(bytes, [0x4d, 0x4d, 0x00, 0x2a]) ||
    matchesBytes(bytes, [0x49, 0x49, 0x2b, 0x00]) ||
    matchesBytes(bytes, [0x4d, 0x4d, 0x00, 0x2b])
  ) {
    return { label: 'TIFF', extension: 'tif' };
  }
  // ZIP archive
  if (matchesBytes(bytes, [0x50, 0x4b, 0x03, 0x04])) {
    return { label: 'ZIP', extension: 'zip' };
  }
  // gzip
  if (matchesBytes(bytes, [0x1f, 0x8b])) {
    return { label: 'gzip', extension: 'gz' };
  }
  // PDF
  if (asciiAt(bytes, 0, 5) === '%PDF-') {
    return { label: 'PDF', extension: 'pdf' };
  }
  // SQLite / GeoPackage
  if (asciiAt(bytes, 0, 15) === 'SQLite format 3' && bytes[15] === 0x00) {
    return { label: 'SQLite', extension: 'sqlite' };
  }
  // Apache Parquet
  if (asciiAt(bytes, 0, 4) === 'PAR1') {
    return { label: 'Parquet', extension: 'parquet' };
  }
  // FlatGeobuf
  if (matchesBytes(bytes, [0x66, 0x67, 0x62, 0x03])) {
    return { label: 'FlatGeobuf', extension: 'fgb' };
  }
  return null;
}

// Whether a body looks like readable UTF-8 text (no NUL bytes, valid UTF-8, mostly printable).
function looksLikeUtf8Text(body: ArrayBuffer): boolean {
  if (body.byteLength === 0) return true;
  const sample = new Uint8Array(body, 0, Math.min(body.byteLength, 8192));
  if (sample.includes(0)) return false;
  try {
    // Only decode the whole buffer when small, otherwise validate a slice trimmed before any truncated multi-byte sequence
    let end = sample.length;
    if (sample.length < body.byteLength) {
      while (end > 0 && (sample[end - 1] & 0xc0) === 0x80) end--;
      if (end > 0 && (sample[end - 1] & 0x80) !== 0) end--;
    }
    const text = new TextDecoder('utf-8', { fatal: true }).decode(sample.subarray(0, end));
    // Reject bodies dominated by non-whitespace C0 control characters
    let control = 0;
    for (let i = 0; i < text.length; i++) {
      const code = text.charCodeAt(i);
      if (code < 0x20 && code !== 0x09 && code !== 0x0a && code !== 0x0d) control++;
    }
    return control <= text.length * 0.05;
  } catch {
    return false;
  }
}

// Whether a response should use the binary download path instead of UTF-8 text decoding.
// On HTTP error responses (4xx/5xx), readable UTF-8 bodies (e.g. JSON errors served with
// application/octet-stream) stay on the text path so Raw shows the server's error message.
export function isBinaryResponse(contentType: string, body: ArrayBuffer, status = 200): boolean {
  if (status === 204 || status === 304) return false;
  if (isRenderableImageType(contentType)) return false;

  const isError = status >= 400;
  if (isBinaryMediaType(contentType)) {
    if (isError && (body.byteLength === 0 || looksLikeUtf8Text(body))) return false;
    return true;
  }

  // Empty/missing Content-Type: only treat as binary if the bytes themselves look binary
  if (!mediaTypeOf(contentType) && body.byteLength > 0) {
    const head = new Uint8Array(body, 0, Math.min(body.byteLength, 32));
    if (sniffBinaryFormat(head) !== null) return true;
    return !looksLikeUtf8Text(body);
  }

  return false;
}

// Resolves a human-readable format name and file extension from Content-Type, bytes, and URL.
export function describeBinaryFormat(contentType: string, bytes: Uint8Array, url: string): { format: string | null; extension: string } {
  const type = mediaTypeOf(contentType);
  const byType = BINARY_MEDIA_TYPES[type];
  const sniffed = sniffBinaryFormat(bytes);

  const mentionsGeoTiff = /geotiff/i.test(contentType) || /[?&]f=[^&]*geotiff/i.test(url);

  // Specific media type takes priority for extension & container semantics (e.g. NetCDF-4 uses HDF5 magic,
  // GeoPackage uses SQLite magic, GeoTIFF uses TIFF magic), while magic bytes refine generic/edition labels.
  if (byType && byType.label) {
    if (type === 'image/tiff' || type === 'image/x-tiff' || type === 'image/tiff-fx') {
      return { format: mentionsGeoTiff ? 'GeoTIFF' : 'TIFF', extension: 'tif' };
    }
    if ((type === 'application/x-netcdf' || type === 'application/netcdf') && sniffed?.label === 'HDF5') {
      return { format: 'NetCDF-4', extension: 'nc' };
    }
    if (
      (type === 'application/grib' || type === 'application/x-grib' || type === 'application/wmo-grib' || type === 'application/vnd.wmo.grib') &&
      (sniffed?.label === 'GRIB' || sniffed?.label === 'GRIB2')
    ) {
      return { format: sniffed.label, extension: sniffed.extension };
    }
    return { format: byType.label, extension: byType.extension };
  }

  if (sniffed) {
    if (sniffed.label === 'TIFF' && mentionsGeoTiff) {
      return { format: 'GeoTIFF', extension: 'tif' };
    }
    return { format: sniffed.label, extension: sniffed.extension };
  }

  return { format: null, extension: byType?.extension ?? 'bin' };
}

// Strips path separators, control characters, and characters invalid in filenames across OSes.
function sanitizeFilename(raw: string): string | null {
  // Keep only the basename if a header included a directory path
  const base = raw.split(/[\\/]/).pop() ?? '';
  // eslint-disable-next-line no-control-regex
  const cleaned = base.replace(/[\x00-\x1f\x7f<>:"|?*]/g, '-').replace(/^[\s.]+|[\s.]+$/g, '');
  if (!cleaned || cleaned === '.' || cleaned === '..') return null;
  return cleaned;
}

// Extracts a filename from a Content-Disposition header (RFC 6266 / RFC 5987).
export function filenameFromDisposition(header: string | null): string | null {
  if (!header) return null;
  // Prefer RFC 5987 filename*=charset'lang'percent-encoded (also tolerating optional surrounding quotes)
  const extMatch = /(?:^|[;\s])filename\*\s*=\s*"?([^';\s"]+)'[^']*?'([^;\s"]+)"?/i.exec(header);
  if (extMatch) {
    try {
      const decoded = decodeURIComponent(extMatch[2]);
      const safe = sanitizeFilename(decoded);
      if (safe) return safe;
    } catch {
      // Fall through to plain filename=
    }
  }
  const quotedMatch = /(?:^|[;\s])filename\s*=\s*"((?:\\.|[^"\\])*)"/i.exec(header);
  if (quotedMatch) {
    // Only unescape \" and \\ so literal Windows paths like "C:\temp\tile.tif" keep their separators for basename extraction
    const unescaped = quotedMatch[1].replace(/\\(["\\])/g, '$1');
    return sanitizeFilename(unescaped);
  }
  const plainMatch = /(?:^|[;\s])filename\s*=\s*([^;\s"]+)/i.exec(header);
  if (plainMatch) {
    return sanitizeFilename(plainMatch[1]);
  }
  return null;
}

// Derives a sensible download filename from Content-Disposition, or from the URL path and detected extension.
export function downloadFilename({
  url,
  headers,
  extension,
}: {
  url: string;
  headers: ResponseHeader[];
  extension: string;
}): string {
  const fromHeader = filenameFromDisposition(headerOf(headers, 'content-disposition'));
  if (fromHeader) return fromHeader;

  const ext = extension.replace(/^\.+/, '') || 'bin';
  let stem = '';
  try {
    const segments = new URL(url).pathname
      .split('/')
      .filter(Boolean)
      .map(segment => {
        try {
          return decodeURIComponent(segment);
        } catch {
          return segment;
        }
      });

    const last = segments[segments.length - 1];
    // If the URL already ends with a filename carrying a matching extension (e.g. forecast.nc), preserve it
    if (last && last.toLowerCase().endsWith(`.${ext.toLowerCase()}`)) {
      const safe = sanitizeFilename(last);
      if (safe) return safe;
    }

    const colIdx = segments.lastIndexOf('collections');
    if (colIdx >= 0 && colIdx + 1 < segments.length) {
      const collectionId = segments[colIdx + 1];
      const after = segments.slice(colIdx + 2);
      stem = after.length >= 1 ? `${collectionId}-${after[after.length - 1]}` : collectionId;
    } else if (last) {
      stem = last.replace(/\.[^.]+$/, '');
    }
  } catch {
    // Malformed URL: fall back to generic filename
  }

  const trimmed = (sanitizeFilename(stem) ?? 'response').slice(0, 120).replace(/[\s.]+$/g, '');
  const safeStem = trimmed || 'response';
  return `${safeStem}.${ext}`;
}

// Always creates the download blob as application/octet-stream so navigating to the blob: URL
// triggers a download rather than executing active content in the app's origin.
export function binaryUrlOf(body: ArrayBuffer): string {
  return URL.createObjectURL(new Blob([body], { type: 'application/octet-stream' }));
}

export function releaseBinaryUrl(url: string): void {
  if (url.startsWith('blob:')) URL.revokeObjectURL(url);
}

export function buildBinaryResponse({
  body,
  contentType,
  headers,
  url,
}: {
  body: ArrayBuffer;
  contentType: string;
  headers: ResponseHeader[];
  url: string;
}): BinaryResponse {
  const head = new Uint8Array(body, 0, Math.min(body.byteLength, 32));
  const { format, extension } = describeBinaryFormat(contentType, head, url);
  return {
    url: binaryUrlOf(body),
    filename: downloadFilename({ url, headers, extension }),
    mediaType: mediaTypeOf(contentType),
    format,
    sizeBytes: body.byteLength,
  };
}
