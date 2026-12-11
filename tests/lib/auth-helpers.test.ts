import { describe, expect, it } from 'vitest';
import { postJson } from '@/lib/api-client';
import { compactPhone, otpCodeSchema, staffLoginSchema, wargaPhoneSchema } from '@/lib/auth-schemas';
import { roleHome, safeNext } from '@/lib/redirect';

describe('safeNext', () => {
  it('menerima tujuan di dalam situs', () => {
    expect(safeNext('/lapor/baru')).toBe('/lapor/baru');
    expect(safeNext('/laporan?status=active')).toBe('/laporan?status=active');
  });
  it('menolak tujuan di luar situs atau yang mencurigakan', () => {
    for (const bad of ['https://evil.example', '//evil.example', '/\\evil.example', 'lapor/baru', '', null, undefined]) {
      expect(safeNext(bad as string | null | undefined, '/aman')).toBe('/aman');
    }
  });
  it('menentukan beranda per peran', () => {
    expect(roleHome('petugas')).toBe('/petugas');
    expect(roleHome('koordinator')).toBe('/koordinator');
    expect(roleHome('warga')).toBe('/laporan');
  });
});

describe('skema login', () => {
  const base = { phone: '0812 3456 7890', displayName: '', consentAccepted: true };
  it('menerima nomor HP Indonesia dalam beberapa format', () => {
    for (const phone of ['0812 3456 7890', '+62 812-3456-7890', '6281234567890']) expect(wargaPhoneSchema.safeParse({ ...base, phone }).success).toBe(true);
    expect(compactPhone('0812-3456 7890')).toBe('081234567890');
  });
  it('menolak nomor, kode OTP, dan persetujuan yang tidak valid', () => {
    expect(wargaPhoneSchema.safeParse({ ...base, phone: '12345' }).success).toBe(false);
    expect(otpCodeSchema.safeParse('12ab56').success).toBe(false);
    expect(otpCodeSchema.safeParse('123456').success).toBe(true);
    expect(wargaPhoneSchema.safeParse({ ...base, consentAccepted: false }).success).toBe(false);
  });
  it('memvalidasi form staf', () => {
    expect(staffLoginSchema.safeParse({ email: 'bukan-email', password: 'x' }).success).toBe(false);
    expect(staffLoginSchema.safeParse({ email: 'a@b.id', password: '' }).success).toBe(false);
    expect(staffLoginSchema.safeParse({ email: 'a@b.id', password: 'x' }).success).toBe(true);
  });
});

describe('postJson', () => {
  const reply = (status: number, body: unknown, headers: Record<string, string> = {}) =>
    (async () => new Response(JSON.stringify(body), { status, headers })) as unknown as typeof fetch;

  it('mengembalikan data saat berhasil', async () => {
    const r = await postJson<{ ok: boolean }>('/x', {}, reply(200, { ok: true }));
    expect(r).toEqual({ ok: true, data: { ok: true } });
  });
  it('membaca kode, pesan, dan Retry-After dari galat API', async () => {
    const r = await postJson('/x', {}, reply(429, { error: { code: 'RATE_LIMITED', message: 'Terlalu sering' } }, { 'Retry-After': '42' }));
    expect(r).toEqual({ ok: false, error: { code: 'RATE_LIMITED', message: 'Terlalu sering', status: 429, retryAfterSeconds: 42 } });
  });
  it('menangani jaringan putus tanpa melempar', async () => {
    const r = await postJson('/x', {}, (async () => { throw new Error('offline'); }) as unknown as typeof fetch);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error.code).toBe('NETWORK');
  });
});
