import { describe, expect, it } from 'vitest';
import {
  detectMediaTypeFromBytes,
  parseMp4DurationSeconds,
  stripImageExif,
  validateAndSanitizeUpload,
  validateFileSize,
} from '@/domain/media';

function asciiBytes(text: string): Uint8Array {
  return new Uint8Array(Array.from(text).map((ch) => ch.charCodeAt(0)));
}

function concatBytes(parts: Uint8Array[]): Uint8Array {
  const total = parts.reduce((sum, p) => sum + p.length, 0);
  const out = new Uint8Array(total);
  let offset = 0;
  for (const part of parts) {
    out.set(part, offset);
    offset += part.length;
  }
  return out;
}

function makeJpegSegment(markerByte: number, payload: Uint8Array): Uint8Array {
  const seg = new Uint8Array(4 + payload.length);
  seg[0] = 0xff;
  seg[1] = markerByte;
  new DataView(seg.buffer).setUint16(2, payload.length + 2, false);
  seg.set(payload, 4);
  return seg;
}

function buildSyntheticJpegWithExif(): Uint8Array {
  const soi = new Uint8Array([0xff, 0xd8]);
  const app0 = makeJpegSegment(0xe0, asciiBytes('JFIF\0\x01\x01\0\0\x01\0\x01\0\0'));
  const app1Exif = makeJpegSegment(0xe1, asciiBytes('Exif\0\0SECRET_GPS_LAT_LNG'));
  const app2Icc = makeJpegSegment(0xe2, asciiBytes('ICC_PROFILE\0DATA'));
  const app13 = makeJpegSegment(0xed, asciiBytes('Photoshop 3.0 SECRET_IPTC'));
  const com = makeJpegSegment(0xfe, asciiBytes('SECRET_CAMERA_COMMENT'));
  const dqt = makeJpegSegment(0xdb, new Uint8Array(65).fill(1));
  const sof0 = makeJpegSegment(0xc0, new Uint8Array(11).fill(8));
  const sosHeader = makeJpegSegment(0xda, new Uint8Array([1, 1, 0, 0, 63, 0]));
  const scanData = new Uint8Array([0x12, 0x34, 0xff, 0x00, 0x56]);
  const eoi = new Uint8Array([0xff, 0xd9]);

  return concatBytes([soi, app0, app1Exif, app2Icc, app13, com, dqt, sof0, sosHeader, scanData, eoi]);
}

function makePngChunk(type: string, data: Uint8Array): Uint8Array {
  const chunk = new Uint8Array(12 + data.length);
  new DataView(chunk.buffer).setUint32(0, data.length, false);
  chunk.set(asciiBytes(type), 4);
  chunk.set(data, 8);
  return chunk;
}

function buildSyntheticPngWithExif(): Uint8Array {
  const sig = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const ihdr = makePngChunk('IHDR', new Uint8Array(13).fill(1));
  const exif = makePngChunk('eXIf', asciiBytes('SECRET_EXIF_GPS'));
  const text = makePngChunk('tEXt', asciiBytes('Author\0SECRET_AUTHOR'));
  const idat = makePngChunk('IDAT', new Uint8Array([1, 2, 3, 4]));
  const iend = makePngChunk('IEND', new Uint8Array(0));
  return concatBytes([sig, ihdr, exif, text, idat, iend]);
}

function makeWebpChunk(fourCC: string, payload: Uint8Array): Uint8Array {
  const pad = payload.length % 2;
  const chunk = new Uint8Array(8 + payload.length + pad);
  chunk.set(asciiBytes(fourCC), 0);
  new DataView(chunk.buffer).setUint32(4, payload.length, true);
  chunk.set(payload, 8);
  return chunk;
}

function buildSyntheticWebpWithExif(): Uint8Array {
  const vp8xPayload = new Uint8Array(10);
  vp8xPayload[0] = 0x0c; // flag EXIF (0x08) + XMP (0x04) aktif
  const vp8x = makeWebpChunk('VP8X', vp8xPayload);
  const vp8 = makeWebpChunk('VP8 ', new Uint8Array([1, 2, 3, 4, 5]));
  const exif = makeWebpChunk('EXIF', asciiBytes('SECRET_WEBP_EXIF'));
  const xmp = makeWebpChunk('XMP ', asciiBytes('<xmp>SECRET_XMP</xmp>'));

  const body = concatBytes([vp8x, vp8, exif, xmp]);
  const header = new Uint8Array(12);
  header.set(asciiBytes('RIFF'), 0);
  new DataView(header.buffer).setUint32(4, 4 + body.length, true);
  header.set(asciiBytes('WEBP'), 8);
  return concatBytes([header, body]);
}

function makeIsoBox(type: string, payload: Uint8Array): Uint8Array {
  const box = new Uint8Array(8 + payload.length);
  new DataView(box.buffer).setUint32(0, box.length, false);
  box.set(asciiBytes(type), 4);
  box.set(payload, 8);
  return box;
}

function buildSyntheticMp4(params: {
  timescale: number;
  duration: number | bigint;
  version?: 0 | 1;
  moovAfterMdat?: boolean;
}): Uint8Array {
  const version = params.version ?? 0;
  const ftyp = makeIsoBox('ftyp', concatBytes([asciiBytes('isom'), new Uint8Array(4), asciiBytes('isommp42')]));
  const mdat = makeIsoBox('mdat', new Uint8Array(24).fill(0xaa));

  let mvhdPayload: Uint8Array;
  if (version === 0) {
    mvhdPayload = new Uint8Array(100);
    mvhdPayload[0] = 0;
    const view = new DataView(mvhdPayload.buffer);
    view.setUint32(12, params.timescale, false);
    view.setUint32(16, Number(params.duration), false);
  } else {
    mvhdPayload = new Uint8Array(112);
    mvhdPayload[0] = 1;
    const view = new DataView(mvhdPayload.buffer);
    view.setUint32(20, params.timescale, false);
    view.setBigUint64(24, BigInt(params.duration), false);
  }

  const mvhd = makeIsoBox('mvhd', mvhdPayload);
  const moov = makeIsoBox('moov', mvhd);

  return params.moovAfterMdat
    ? concatBytes([ftyp, mdat, moov])
    : concatBytes([ftyp, moov, mdat]);
}

describe('Domain Media Validation, MP4 Duration, dan EXIF Stripper', () => {
  it('mendeteksi magic bytes dan menolak tipe palsu atau ukuran tidak valid', () => {
    const jpeg = buildSyntheticJpegWithExif();
    const png = buildSyntheticPngWithExif();
    const webp = buildSyntheticWebpWithExif();
    const mp4 = buildSyntheticMp4({ timescale: 1000, duration: 10_000 });

    expect(detectMediaTypeFromBytes(jpeg)).toBe('image/jpeg');
    expect(detectMediaTypeFromBytes(png)).toBe('image/png');
    expect(detectMediaTypeFromBytes(webp)).toBe('image/webp');
    expect(detectMediaTypeFromBytes(mp4)).toBe('video/mp4');
    expect(detectMediaTypeFromBytes(asciiBytes('not an image file at all'))).toBeNull();

    expect(validateFileSize('image/jpeg', 0).valid).toBe(false);
    expect(validateFileSize('image/jpeg', 5 * 1024 * 1024).valid).toBe(true);
    expect(validateFileSize('image/jpeg', 5 * 1024 * 1024 + 1).valid).toBe(false);
    expect(validateFileSize('video/mp4', 50 * 1024 * 1024).valid).toBe(true);
    expect(validateFileSize('video/mp4', 50 * 1024 * 1024 + 1).valid).toBe(false);

    expect(() =>
      validateAndSanitizeUpload({ bytes: png, declaredMimeType: 'video/mp4' }),
    ).toThrow(/tidak cocok/);
  });

  it('menghapus EXIF/XMP/IPTC/COM dari JPEG sambil mempertahankan piksel dan ICC profile', () => {
    const dirtyJpeg = buildSyntheticJpegWithExif();
    const clean = stripImageExif(dirtyJpeg, 'image/jpeg');
    const cleanText = new TextDecoder('latin1').decode(clean);

    expect(detectMediaTypeFromBytes(clean)).toBe('image/jpeg');
    expect(cleanText).not.toContain('SECRET_GPS_LAT_LNG');
    expect(cleanText).not.toContain('SECRET_IPTC');
    expect(cleanText).not.toContain('SECRET_CAMERA_COMMENT');
    expect(cleanText).toContain('JFIF');
    expect(cleanText).toContain('ICC_PROFILE');
  });

  it('menghapus chunk eXIf dan tEXt dari PNG tanpa merusak header', () => {
    const dirtyPng = buildSyntheticPngWithExif();
    const clean = stripImageExif(dirtyPng, 'image/png');
    const cleanText = new TextDecoder('latin1').decode(clean);

    expect(detectMediaTypeFromBytes(clean)).toBe('image/png');
    expect(cleanText).not.toContain('SECRET_EXIF_GPS');
    expect(cleanText).not.toContain('SECRET_AUTHOR');
    expect(cleanText).toContain('IHDR');
    expect(cleanText).toContain('IDAT');
    expect(cleanText).toContain('IEND');
  });

  it('menghapus chunk EXIF/XMP dan membersihkan flag VP8X pada WebP', () => {
    const dirtyWebp = buildSyntheticWebpWithExif();
    const clean = stripImageExif(dirtyWebp, 'image/webp');
    const cleanText = new TextDecoder('latin1').decode(clean);

    expect(detectMediaTypeFromBytes(clean)).toBe('image/webp');
    expect(cleanText).not.toContain('SECRET_WEBP_EXIF');
    expect(cleanText).not.toContain('SECRET_XMP');
    expect(cleanText).toContain('VP8 ');

    // Cek panjang RIFF ter-update (total - 8) dan flag VP8X bits 0x0c sudah 0
    const riffSize = new DataView(clean.buffer, clean.byteOffset, clean.byteLength).getUint32(4, true);
    expect(riffSize).toBe(clean.length - 8);
    expect(clean[20]! & 0x0c).toBe(0);
  });

  it('menolak file palsu/korup tanpa struktur gambar lengkap dan menolak container HEIC/AVIF', () => {
    const fakeJpeg = concatBytes([new Uint8Array([0xff, 0xd8]), makeJpegSegment(0xe1, asciiBytes('Exif\0\0'))]);
    expect(() => validateAndSanitizeUpload({ bytes: fakeJpeg })).toThrow(/tidak lengkap/);

    const truncatedJpegNoEoi = concatBytes([
      new Uint8Array([0xff, 0xd8]),
      makeJpegSegment(0xc0, new Uint8Array(11).fill(8)),
      makeJpegSegment(0xda, new Uint8Array([1, 1, 0, 0, 63, 0])),
      new Uint8Array([0x12, 0x34, 0x56]),
    ]);
    expect(() => validateAndSanitizeUpload({ bytes: truncatedJpegNoEoi })).toThrow(/tidak lengkap/);

    const fakePngNoIdat = concatBytes([
      new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
      makePngChunk('IHDR', new Uint8Array(13).fill(1)),
      makePngChunk('IEND', new Uint8Array(0)),
    ]);
    expect(() => validateAndSanitizeUpload({ bytes: fakePngNoIdat })).toThrow(/tidak lengkap/);

    const emptyWebp = concatBytes([asciiBytes('RIFF'), new Uint8Array([4, 0, 0, 0]), asciiBytes('WEBP')]);
    expect(() => validateAndSanitizeUpload({ bytes: emptyWebp })).toThrow(/WebP/);

    const fakeHeic = makeIsoBox(
      'ftyp',
      concatBytes([asciiBytes('heic'), new Uint8Array(4), asciiBytes('mif1isom')]),
    );
    expect(detectMediaTypeFromBytes(fakeHeic)).toBeNull();
  });

  it('membaca durasi MP4 v0/v1 dan menolak video > 30 detik atau korup (FR-14)', () => {
    const mp4ValidV0 = buildSyntheticMp4({ timescale: 1000, duration: 29_500, version: 0 });
    expect(parseMp4DurationSeconds(mp4ValidV0)).toBeCloseTo(29.5, 2);
    const checkedValid = validateAndSanitizeUpload({ bytes: mp4ValidV0 });
    expect(checkedValid.mediaKind).toBe('video');
    expect(checkedValid.durationSeconds).toBe(29.5);

    const mp4ValidV1LateMoov = buildSyntheticMp4({
      timescale: 600,
      duration: 12_000n,
      version: 1,
      moovAfterMdat: true,
    });
    expect(parseMp4DurationSeconds(mp4ValidV1LateMoov)).toBeCloseTo(20, 2);

    const mp4TooLong = buildSyntheticMp4({ timescale: 1000, duration: 30_500, version: 0 });
    expect(() => validateAndSanitizeUpload({ bytes: mp4TooLong })).toThrow(/melebihi batas 30 detik/);

    const mp4NoMoov = makeIsoBox('ftyp', concatBytes([asciiBytes('isom'), new Uint8Array(4), asciiBytes('isom')]));
    expect(() => validateAndSanitizeUpload({ bytes: mp4NoMoov })).toThrow(/tidak dapat dibaca/);
  });
});
