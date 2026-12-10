import { UPLOAD_LIMITS } from '@/config/constants';
import type { MediaKind, SupportedImageMime, SupportedMediaMime } from './types';

const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a] as const;

const IMAGE_BMFF_BRANDS = new Set([
  'heic',
  'heix',
  'hevc',
  'hevx',
  'heim',
  'heis',
  'avif',
  'avis',
  'mif1',
  'msf1',
]);

const MP4_BRANDS = new Set([
  'isom',
  'iso2',
  'iso3',
  'iso4',
  'iso5',
  'iso6',
  'mp41',
  'mp42',
  'avc1',
  'M4V ',
  'm4v ',
  'mp4v',
  'f4v ',
  'qt  ',
  'MSNV',
  'dash',
]);

const PNG_STRIP_CHUNKS = new Set(['eXIf', 'tEXt', 'zTXt', 'iTXt', 'tIME']);

function readAscii(bytes: Uint8Array, start: number, length: number): string {
  let out = '';
  for (let i = 0; i < length; i += 1) {
    out += String.fromCharCode(bytes[start + i] ?? 0);
  }
  return out;
}

function readUint32BE(bytes: Uint8Array, offset: number): number {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  return view.getUint32(offset, false);
}

function readUint32LE(bytes: Uint8Array, offset: number): number {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  return view.getUint32(offset, true);
}

function readUint16BE(bytes: Uint8Array, offset: number): number {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  return view.getUint16(offset, false);
}

function readUint64BE(bytes: Uint8Array, offset: number): bigint {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  return view.getBigUint64(offset, false);
}

function concatUint8Arrays(chunks: readonly Uint8Array[]): Uint8Array {
  const total = chunks.reduce((sum, item) => sum + item.length, 0);
  const out = new Uint8Array(total);
  let cursor = 0;
  for (const chunk of chunks) {
    out.set(chunk, cursor);
    cursor += chunk.length;
  }
  return out;
}

export function detectMediaTypeFromBytes(bytes: Uint8Array): SupportedMediaMime | null {
  if (bytes.length < 12) {
    return null;
  }

  // JPEG: FF D8 FF
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return 'image/jpeg';
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (PNG_SIGNATURE.every((val, idx) => bytes[idx] === val)) {
    return 'image/png';
  }

  // WebP: RIFF....WEBP
  if (readAscii(bytes, 0, 4) === 'RIFF' && readAscii(bytes, 8, 4) === 'WEBP') {
    return 'image/webp';
  }

  // MP4 (ISO BMFF): box ftyp di offset 4
  if (readAscii(bytes, 4, 4) === 'ftyp') {
    const boxSize = readUint32BE(bytes, 0);
    if (boxSize < 16 || boxSize > bytes.length) {
      return null;
    }
    const majorBrand = readAscii(bytes, 8, 4);
    if (IMAGE_BMFF_BRANDS.has(majorBrand)) {
      return null;
    }
    if (MP4_BRANDS.has(majorBrand)) {
      return 'video/mp4';
    }
    for (let pos = 16; pos + 4 <= boxSize; pos += 4) {
      if (MP4_BRANDS.has(readAscii(bytes, pos, 4))) {
        return 'video/mp4';
      }
    }
  }

  return null;
}

export function getMediaKind(mimeType: SupportedMediaMime): MediaKind {
  return mimeType === 'video/mp4' ? 'video' : 'photo';
}

export function validateFileSize(
  mimeType: SupportedMediaMime,
  byteLength: number,
): { valid: boolean; reason?: string } {
  if (!Number.isFinite(byteLength) || byteLength <= 0) {
    return { valid: false, reason: 'File unggahan kosong' };
  }

  if (mimeType === 'video/mp4') {
    if (byteLength > UPLOAD_LIMITS.maxVideoBytes) {
      return { valid: false, reason: 'Ukuran video maksimal 50 MB' };
    }
    return { valid: true };
  }

  if (byteLength > UPLOAD_LIMITS.maxImageBytes) {
    return { valid: false, reason: 'Ukuran foto maksimal 5 MB' };
  }

  return { valid: true };
}

interface IsoBoxHeader {
  type: string;
  headerSize: number;
  boxSize: number;
}

function readIsoBoxHeader(bytes: Uint8Array, offset: number, limit: number): IsoBoxHeader | null {
  if (offset + 8 > limit) {
    return null;
  }

  const size32 = readUint32BE(bytes, offset);
  const type = readAscii(bytes, offset + 4, 4);

  if (size32 === 0) {
    return { type, headerSize: 8, boxSize: limit - offset };
  }

  if (size32 === 1) {
    if (offset + 16 > limit) {
      return null;
    }
    const size64 = readUint64BE(bytes, offset + 8);
    if (size64 < 16n || size64 > BigInt(limit - offset)) {
      return null;
    }
    return { type, headerSize: 16, boxSize: Number(size64) };
  }

  if (size32 < 8 || offset + size32 > limit) {
    return null;
  }

  return { type, headerSize: 8, boxSize: size32 };
}

export function parseMp4DurationSeconds(bytes: Uint8Array): number | null {
  let offset = 0;

  while (offset + 8 <= bytes.length) {
    const topBox = readIsoBoxHeader(bytes, offset, bytes.length);
    if (!topBox) {
      return null;
    }

    if (topBox.type === 'moov') {
      const moovEnd = offset + topBox.boxSize;
      let childOffset = offset + topBox.headerSize;

      while (childOffset + 8 <= moovEnd) {
        const childBox = readIsoBoxHeader(bytes, childOffset, moovEnd);
        if (!childBox) {
          return null;
        }

        if (childBox.type === 'mvhd') {
          const payloadStart = childOffset + childBox.headerSize;
          const payloadEnd = childOffset + childBox.boxSize;
          if (payloadEnd - payloadStart < 20) {
            return null;
          }

          const version = bytes[payloadStart];
          if (version === 0) {
            const timescale = readUint32BE(bytes, payloadStart + 12);
            const duration = readUint32BE(bytes, payloadStart + 16);
            if (timescale === 0 || duration === 0xffffffff) {
              return null;
            }
            return duration / timescale;
          }

          if (version === 1) {
            if (payloadEnd - payloadStart < 32) {
              return null;
            }
            const timescale = readUint32BE(bytes, payloadStart + 20);
            const duration = readUint64BE(bytes, payloadStart + 24);
            if (timescale === 0 || duration === 0xffffffffffffffffn) {
              return null;
            }
            return Number(duration) / timescale;
          }

          return null;
        }

        childOffset += childBox.boxSize;
      }

      return null;
    }

    offset += topBox.boxSize;
  }

  return null;
}

function shouldKeepJpegApp2(segmentPayload: Uint8Array): boolean {
  return segmentPayload.length >= 12 && readAscii(segmentPayload, 0, 12) === 'ICC_PROFILE\0';
}

function shouldKeepJpegApp14(segmentPayload: Uint8Array): boolean {
  return segmentPayload.length >= 5 && readAscii(segmentPayload, 0, 5) === 'Adobe';
}

function isJpegSofMarker(marker: number): boolean {
  return (
    (marker >= 0xc0 && marker <= 0xc3) ||
    (marker >= 0xc5 && marker <= 0xc7) ||
    (marker >= 0xc9 && marker <= 0xcb) ||
    (marker >= 0xcd && marker <= 0xcf)
  );
}

function stripJpegMetadata(bytes: Uint8Array): Uint8Array {
  if (bytes.length < 4 || bytes[0] !== 0xff || bytes[1] !== 0xd8) {
    throw new Error('Header JPEG tidak valid');
  }

  const out: Uint8Array[] = [bytes.subarray(0, 2)];
  let pos = 2;
  let sawSof = false;
  let sawSos = false;

  while (pos < bytes.length) {
    while (pos < bytes.length && bytes[pos] === 0xff && bytes[pos + 1] === 0xff) {
      pos += 1;
    }

    if (pos + 1 >= bytes.length || bytes[pos] !== 0xff) {
      throw new Error('Struktur marker JPEG korup');
    }

    const marker = bytes[pos + 1]!;

    // Standalone markers: EOI, TEM, RST0..RST7
    if (marker === 0xd9) {
      if (!sawSof || !sawSos) {
        throw new Error('Data gambar JPEG tidak lengkap');
      }
      out.push(bytes.subarray(pos, pos + 2));
      return concatUint8Arrays(out);
    }

    if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7) || marker === 0xd8) {
      out.push(bytes.subarray(pos, pos + 2));
      pos += 2;
      continue;
    }

    if (pos + 4 > bytes.length) {
      throw new Error('Segmen JPEG terpotong');
    }

    const segLength = readUint16BE(bytes, pos + 2);
    const segEnd = pos + 2 + segLength;
    if (segLength < 2 || segEnd > bytes.length) {
      throw new Error('Panjang segmen JPEG tidak valid');
    }

    if (isJpegSofMarker(marker)) {
      sawSof = true;
    }

    // Start of Scan: salin header SOS + data entropy hingga marker non-stuffing berikutnya
    if (marker === 0xda) {
      sawSos = true;
      let scanCursor = segEnd;
      while (scanCursor + 1 < bytes.length) {
        if (bytes[scanCursor] === 0xff) {
          const next = bytes[scanCursor + 1]!;
          if (next === 0x00 || (next >= 0xd0 && next <= 0xd7)) {
            scanCursor += 2;
            continue;
          }
          if (next === 0xff) {
            scanCursor += 1;
            continue;
          }
          break;
        }
        scanCursor += 1;
      }

      if (scanCursor + 1 >= bytes.length) {
        if (!sawSof) {
          throw new Error('Data gambar JPEG tidak lengkap');
        }
        out.push(bytes.subarray(pos));
        return concatUint8Arrays(out);
      }

      out.push(bytes.subarray(pos, scanCursor));
      pos = scanCursor;
      continue;
    }

    const payload = bytes.subarray(pos + 4, segEnd);
    const isMetadataMarker =
      marker === 0xfe ||
      (marker >= 0xe1 && marker <= 0xef && !(marker === 0xe2 && shouldKeepJpegApp2(payload)) && !(marker === 0xee && shouldKeepJpegApp14(payload)));

    if (!isMetadataMarker) {
      out.push(bytes.subarray(pos, segEnd));
    }

    pos = segEnd;
  }

  if (!sawSof || !sawSos) {
    throw new Error('Data gambar JPEG tidak lengkap');
  }

  return concatUint8Arrays(out);
}

function stripPngMetadata(bytes: Uint8Array): Uint8Array {
  if (bytes.length < 8 || !PNG_SIGNATURE.every((val, idx) => bytes[idx] === val)) {
    throw new Error('Header PNG tidak valid');
  }

  const out: Uint8Array[] = [bytes.subarray(0, 8)];
  let pos = 8;
  let sawIhdr = false;
  let sawIdat = false;
  let sawIend = false;

  while (pos < bytes.length) {
    if (pos + 12 > bytes.length) {
      throw new Error('Chunk PNG terpotong');
    }

    const length = readUint32BE(bytes, pos);
    const chunkType = readAscii(bytes, pos + 4, 4);
    const chunkEnd = pos + 12 + length;

    if (chunkEnd > bytes.length) {
      throw new Error(`Panjang chunk PNG ${chunkType} tidak valid`);
    }

    if (!sawIhdr && chunkType !== 'IHDR') {
      throw new Error('Chunk pertama PNG harus IHDR');
    }
    if (chunkType === 'IHDR') {
      sawIhdr = true;
    }
    if (chunkType === 'IDAT') {
      sawIdat = true;
    }

    if (!PNG_STRIP_CHUNKS.has(chunkType)) {
      out.push(bytes.subarray(pos, chunkEnd));
    }

    pos = chunkEnd;
    if (chunkType === 'IEND') {
      sawIend = true;
      break;
    }
  }

  if (!sawIhdr || !sawIdat || !sawIend) {
    throw new Error('Struktur chunk PNG tidak lengkap');
  }

  return concatUint8Arrays(out);
}

function stripWebpMetadata(bytes: Uint8Array): Uint8Array {
  if (bytes.length < 12 || readAscii(bytes, 0, 4) !== 'RIFF' || readAscii(bytes, 8, 4) !== 'WEBP') {
    throw new Error('Header WebP tidak valid');
  }

  const chunks: Uint8Array[] = [];
  let pos = 12;
  let hasImageChunk = false;

  while (pos < bytes.length) {
    if (pos + 8 > bytes.length) {
      throw new Error('Chunk WebP terpotong');
    }

    const fourCC = readAscii(bytes, pos, 4);
    const payloadSize = readUint32LE(bytes, pos + 4);
    const paddedSize = payloadSize + (payloadSize % 2);
    const chunkEnd = pos + 8 + paddedSize;

    if (pos + 8 + payloadSize > bytes.length) {
      throw new Error(`Panjang chunk WebP ${fourCC} tidak valid`);
    }

    if (fourCC === 'VP8 ' || fourCC === 'VP8L' || fourCC === 'VP8X') {
      hasImageChunk = true;
    }

    const actualEnd = Math.min(chunkEnd, bytes.length);
    if (fourCC !== 'EXIF' && fourCC !== 'XMP ') {
      const slice = new Uint8Array(bytes.subarray(pos, actualEnd));
      if (fourCC === 'VP8X' && payloadSize >= 1) {
        // Kosongkan bit flag EXIF (0x08) dan XMP (0x04) pada header VP8X
        slice[8] = (slice[8] ?? 0) & ~0x0c;
      }
      chunks.push(slice);
    }

    pos = chunkEnd;
  }

  if (!hasImageChunk) {
    throw new Error('Chunk gambar WebP tidak ditemukan');
  }

  const body = concatUint8Arrays(chunks);
  const riffSize = 4 + body.length;
  const header = new Uint8Array(12);
  header.set(bytes.subarray(0, 4), 0);
  new DataView(header.buffer).setUint32(4, riffSize, true);
  header.set(bytes.subarray(8, 12), 8);

  return concatUint8Arrays([header, body]);
}

// shortcut: stripper container EXIF/XMP/metadata murni TS tanpa re-encode piksel (tidak auto-rotate orientasi EXIF), upgrade ke sharp jika butuh resize/re-encode
export function stripImageExif(bytes: Uint8Array, mimeType: SupportedImageMime): Uint8Array {
  switch (mimeType) {
    case 'image/jpeg':
      return stripJpegMetadata(bytes);
    case 'image/png':
      return stripPngMetadata(bytes);
    case 'image/webp':
      return stripWebpMetadata(bytes);
  }
}

export interface SanitizedUploadResult {
  mimeType: SupportedMediaMime;
  mediaKind: MediaKind;
  sanitizedBytes: Uint8Array;
  sizeBytes: number;
  durationSeconds: number | null;
  exifStripped: boolean;
}

export function validateAndSanitizeUpload(params: {
  bytes: Uint8Array;
  declaredMimeType?: string | null;
}): SanitizedUploadResult {
  const { bytes, declaredMimeType } = params;
  const detectedMime = detectMediaTypeFromBytes(bytes);

  if (!detectedMime) {
    throw new Error('Format file tidak didukung; gunakan foto JPG, PNG, WebP atau video MP4');
  }

  if (declaredMimeType && declaredMimeType !== detectedMime) {
    throw new Error('Tipe file tidak cocok dengan isi file sebenarnya');
  }

  const sizeCheck = validateFileSize(detectedMime, bytes.length);
  if (!sizeCheck.valid) {
    throw new Error(sizeCheck.reason ?? 'Ukuran file melebihi batas');
  }

  if (detectedMime === 'video/mp4') {
    const duration = parseMp4DurationSeconds(bytes);
    if (duration === null || !Number.isFinite(duration) || duration <= 0) {
      throw new Error('Durasi video MP4 tidak dapat dibaca');
    }
    if (duration > UPLOAD_LIMITS.maxVideoDurationSeconds) {
      throw new Error(
        `Durasi video ${Math.ceil(duration)} detik melebihi batas ${UPLOAD_LIMITS.maxVideoDurationSeconds} detik`,
      );
    }

    return {
      mimeType: detectedMime,
      mediaKind: 'video',
      sanitizedBytes: bytes,
      sizeBytes: bytes.length,
      durationSeconds: Math.round(duration * 100) / 100,
      exifStripped: false,
    };
  }

  const sanitizedBytes = stripImageExif(bytes, detectedMime);
  return {
    mimeType: detectedMime,
    mediaKind: 'photo',
    sanitizedBytes,
    sizeBytes: sanitizedBytes.length,
    durationSeconds: null,
    exifStripped: true,
  };
}
