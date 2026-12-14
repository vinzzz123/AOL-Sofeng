import { describe, expect, it } from 'vitest';
import { SERVICE_AREA_BOUNDS } from '@/config/constants';
import { isInsideServiceArea, serviceAreaCenter } from '@/lib/geo';
import { filesToUpload, mediaKind, validateCount, validateMedia } from '@/lib/media';
import { reportSchema } from '@/lib/report-schema';
import { uploadEvidence } from '@/lib/upload';

const MB = 1024 * 1024;

describe('wilayah layanan', () => {
  it('pusat wilayah berada di dalam wilayah, titik jauh tidak', () => {
    const c = serviceAreaCenter();
    expect(isInsideServiceArea(c.lat, c.lng)).toBe(true);
    expect(isInsideServiceArea(-6.3, 106.9)).toBe(false);
    expect(isInsideServiceArea(SERVICE_AREA_BOUNDS.maxLat, SERVICE_AREA_BOUNDS.maxLng)).toBe(true);
  });
});

describe('validasi media di browser', () => {
  it('mengenali foto dan video yang didukung', () => {
    expect(mediaKind('image/webp')).toBe('photo');
    expect(mediaKind('video/mp4')).toBe('video');
    expect(mediaKind('image/gif')).toBeNull();
  });
  it('menolak format, ukuran, dan durasi yang melanggar batas', () => {
    expect(validateMedia({ type: 'image/gif', size: 1 })).toMatch(/Format/);
    expect(validateMedia({ type: 'image/jpeg', size: 5 * MB + 1 })).toMatch(/Foto terlalu besar/);
    expect(validateMedia({ type: 'image/jpeg', size: 5 * MB })).toBeNull();
    expect(validateMedia({ type: 'video/mp4', size: 51 * MB })).toMatch(/Video terlalu besar/);
    expect(validateMedia({ type: 'video/mp4', size: MB }, 31)).toMatch(/terlalu panjang/);
    expect(validateMedia({ type: 'video/mp4', size: MB }, 30)).toBeNull();
  });
  it('membatasi jumlah berkas maksimal 3', () => {
    expect(validateCount(2, 1)).toBeNull();
    expect(validateCount(2, 2)).toMatch(/Maksimal 3/);
  });
});

describe('skema laporan', () => {
  const valid = { damageType: 'jalan_rusak', location: { lat: -6.2, lng: 106.78 }, description: 'Lubang dalam di depan sekolah', addressHint: '' };
  it('menerima isian yang benar', () => expect(reportSchema.safeParse(valid).success).toBe(true));
  it('menolak lokasi kosong dan lokasi di luar wilayah', () => {
    expect(reportSchema.safeParse({ ...valid, location: null }).success).toBe(false);
    const outside = reportSchema.safeParse({ ...valid, location: { lat: -6.5, lng: 107 } });
    expect(outside.success).toBe(false);
  });
  it('menolak jenis kerusakan asing dan deskripsi terlalu pendek', () => {
    expect(reportSchema.safeParse({ ...valid, damageType: 'banjir' }).success).toBe(false);
    expect(reportSchema.safeParse({ ...valid, description: 'rusak' }).success).toBe(false);
  });
});

describe('uploadEvidence', () => {
  const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status });
  const blob = new Blob(['x'], { type: 'image/jpeg' });

  it('menjalankan sign, PUT, lalu verify dan mengembalikan token', async () => {
    const calls: string[] = [];
    const fake = (async (url: string, init?: RequestInit) => {
      calls.push(`${init?.method ?? 'GET'} ${url}`);
      if (url === '/api/uploads/sign') return json(200, { stagingPath: 'u/a.jpg', signedUrl: 'https://storage.example/sign' });
      if (url === 'https://storage.example/sign') return new Response(null, { status: 200 });
      return json(200, { verificationToken: 'tok-1' });
    }) as unknown as typeof fetch;
    const result = await uploadEvidence(blob, fake);
    expect(result).toEqual({ ok: true, data: 'tok-1' });
    expect(calls).toEqual(['POST /api/uploads/sign', 'PUT https://storage.example/sign', 'POST /api/uploads/verify']);
  });

  it('berhenti dengan pesan galat jika PUT gagal atau verifikasi ditolak', async () => {
    const putFails = (async (url: string) => (url === '/api/uploads/sign' ? json(200, { stagingPath: 'u/a.jpg', signedUrl: 'https://s/x' }) : new Response(null, { status: 500 }))) as unknown as typeof fetch;
    const r1 = await uploadEvidence(blob, putFails);
    expect(r1.ok).toBe(false);
    const verifyFails = (async (url: string) => {
      if (url === '/api/uploads/sign') return json(200, { stagingPath: 'u/a.jpg', signedUrl: 'https://s/x' });
      if (url === 'https://s/x') return new Response(null, { status: 200 });
      return json(422, { error: { code: 'INVALID_MEDIA', message: 'Berkas bukan foto yang valid' } });
    }) as unknown as typeof fetch;
    const r2 = await uploadEvidence(blob, verifyFails);
    expect(r2.ok).toBe(false);
    if (!r2.ok) expect(r2.error.code).toBe('INVALID_MEDIA');
  });
});

describe('gambar dari video', () => {
  const video = new File(['v'], 'lubang.mp4', { type: 'video/mp4' });
  const photo = new File(['p'], 'foto.jpg', { type: 'image/jpeg' });
  const frame = new Blob(['f'], { type: 'image/jpeg' });

  it('menambahkan gambar video sebagai foto setelah berkas pilihan warga', () => {
    const out = filesToUpload([{ file: video, frame }]);
    expect(out.map((u) => [u.file.name, u.file.type, u.optional])).toEqual([
      ['lubang.mp4', 'video/mp4', false],
      ['lubang-gambar.jpg', 'image/jpeg', true],
    ]);
  });
  it('tidak melewati batas 3 berkas', () => {
    expect(filesToUpload([{ file: video, frame }, { file: photo }, { file: photo }])).toHaveLength(3);
    expect(filesToUpload([{ file: video, frame }, { file: video, frame }])).toHaveLength(3);
  });
  it('tanpa gambar (video tidak bisa dibaca) hanya mengirim berkas asli', () => {
    expect(filesToUpload([{ file: video, frame: null }, { file: photo }])).toHaveLength(2);
  });
});
