import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { verifyOtpUseCase } from '@/application/auth';
import { isAppError } from '@/application/errors';
import { validStartHours } from '@/domain/schedule';
import { embedNonHttpsImage } from '@/infrastructure/ai/evidence-images';
import { InMemoryKasusRepository } from '@/infrastructure/repositories/in-memory-kasus-repository';
import { assignmentSchema, verificationSchema } from '@/lib/staff/schemas';
import { makeUser } from '../helpers/fake-llm';

/** Uji regresi untuk temuan uji browser 2026-12-12 (lihat docs/laporan-pengujian.md). */

describe('F11: jam mulai hanya yang muat dalam jam kerja 08-17', () => {
  it('pekerjaan 6 jam hanya bisa mulai 08.00-11.00', () => {
    expect(validStartHours(6)).toEqual([8, 9, 10, 11]);
  });
  it('pekerjaan 1 jam bisa mulai sampai 16.00, 2,5 jam sampai 14.00', () => {
    expect(validStartHours(1).at(-1)).toBe(16);
    expect(validStartHours(2.5).at(-1)).toBe(14);
  });
  it('durasi lebih dari satu hari kerja atau tidak diketahui tidak punya jam mulai', () => {
    expect(validStartHours(10)).toEqual([]);
    expect(validStartHours(0)).toEqual([]);
    expect(validStartHours(Number.NaN)).toEqual([]);
  });
});

describe('F8: pesan validasi staf berbahasa Indonesia', () => {
  it('keparahan kosong memunculkan "Pilih tingkat keparahan", bukan pesan bawaan Zod', () => {
    const result = verificationSchema.safeParse({ decision: 'valid', severity: '', estimatedDurationHours: '' });
    expect(result.success).toBe(false);
    const messages = result.success ? [] : result.error.issues.map((i) => i.message);
    expect(messages).toContain('Pilih tingkat keparahan');
    expect(messages).toContain('Isi perkiraan durasi');
    expect(messages.join(' ')).not.toMatch(/Number must|Expected|Required/);
  });
  it('keparahan di luar 1-4 juga berbahasa Indonesia', () => {
    const result = verificationSchema.safeParse({ decision: 'valid', severity: '7', estimatedDurationHours: '2' });
    expect(result.success ? [] : result.error.issues.map((i) => i.message)).toEqual(['Pilih tingkat keparahan']);
  });
  it('penugasan wajib memilih satu petugas', () => {
    expect(assignmentSchema.safeParse({ workerId: '', note: '' }).success).toBe(false);
    expect(assignmentSchema.safeParse({ workerId: 'pet-1' }).success).toBe(true);
  });
});

describe('F5: foto ke Claude saat URL storage bukan HTTPS', () => {
  const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]);
  const reply = (body: Uint8Array<ArrayBuffer>, type = 'image/jpeg', ok = true) =>
    vi.fn(async () => new Response(ok ? body : null, { status: ok ? 200 : 404, headers: { 'content-type': type } })) as unknown as typeof fetch;

  it('URL HTTPS diteruskan apa adanya tanpa mengambil foto', async () => {
    const fetchFn = reply(jpeg);
    await expect(embedNonHttpsImage('https://x.supabase.co/storage/v1/object/sign/a.jpg?token=t', fetchFn)).resolves.toEqual({ url: 'https://x.supabase.co/storage/v1/object/sign/a.jpg?token=t' });
    expect(fetchFn).not.toHaveBeenCalled();
  });
  it('URL http lokal diambil server dan dikirim sebagai base64', async () => {
    const image = await embedNonHttpsImage('http://localhost:8000/storage/v1/object/sign/a.jpg', reply(jpeg));
    expect(image).toEqual({ base64: Buffer.from(jpeg).toString('base64'), mediaType: 'image/jpeg' });
  });
  it('bukan gambar, gagal diambil, atau melebihi 5 MB dilewati', async () => {
    await expect(embedNonHttpsImage('http://localhost/a', reply(jpeg, 'text/html'))).resolves.toBeNull();
    await expect(embedNonHttpsImage('http://localhost/a', reply(jpeg, 'image/jpeg', false))).resolves.toBeNull();
    await expect(embedNonHttpsImage('http://localhost/a', reply(new Uint8Array(5 * 1024 * 1024 + 1)))).resolves.toBeNull();
    const boom = vi.fn(async () => {
      throw new Error('ECONNREFUSED');
    }) as unknown as typeof fetch;
    await expect(embedNonHttpsImage('http://localhost/a', boom)).resolves.toBeNull();
  });
});

describe('F4: nomor HP yang sudah milik akun lain', () => {
  it('memberi 409 PHONE_IN_USE yang jelas dan menutup sesi setengah jadi, bukan 500', async () => {
    const repo = new InMemoryKasusRepository();
    repo.seedUser({ ...makeUser('seed-warga', 'warga'), phone: '+628110000011', consentAcceptedAt: new Date().toISOString() });
    const signOut = vi.fn(async () => {});
    let caught: unknown;
    try {
      await verifyOtpUseCase({ phone: '08110000011', token: '123456', consentAccepted: true, verifyOtp: async () => ({ userId: 'akun-baru' }), signOut, repo });
    } catch (err) {
      caught = err;
    }
    expect(isAppError(caught) && caught.code).toBe('PHONE_IN_USE');
    expect(isAppError(caught) && caught.status).toBe(409);
    expect(signOut).toHaveBeenCalledOnce();
  });

  it('seed: nomor HP di auth.users memakai format Supabase Auth tanpa "+", profil aplikasi tetap +62', () => {
    const seed = fs.readFileSync(path.join(process.cwd(), 'supabase/seed.sql'), 'utf8');
    const authUsers = seed.slice(seed.indexOf('INSERT INTO auth.users'), seed.indexOf('INSERT INTO auth.identities'));
    const identities = seed.slice(seed.indexOf('INSERT INTO auth.identities'), seed.indexOf('INSERT INTO public.users'));
    const profiles = seed.slice(seed.indexOf('INSERT INTO public.users'), seed.indexOf('INSERT INTO public.kasus'));
    expect(authUsers).not.toMatch(/'\+62/);
    expect(authUsers).toMatch(/'628110000011'/);
    expect(identities).not.toMatch(/\+62/);
    expect(profiles).toMatch(/'\+628110000011'/);
  });
});

describe('F1, F13: migrasi alur staf dan nama pelapor publik', () => {
  const read = (name: string) => fs.readFileSync(path.join(process.cwd(), 'supabase/migrations', name), 'utf8');

  it('fungsi alur staf hanya bisa dipanggil server (service_role)', () => {
    const sql = read('20261212000002_staff_workflow.sql');
    const functions = [...sql.matchAll(/CREATE OR REPLACE FUNCTION public\.(\w+)\(/g)].map((m) => m[1]);
    expect(functions).toEqual(expect.arrayContaining(['staff_assign', 'staff_submit_verification', 'staff_submit_assessment', 'staff_schedule', 'staff_start_repair', 'staff_finish_repair', 'staff_change_status']));
    for (const fn of functions) {
      expect(sql).toMatch(new RegExp(`REVOKE ALL ON FUNCTION public\\.${fn}\\([^)]*\\) FROM PUBLIC, anon, authenticated;`));
      expect(sql).toMatch(new RegExp(`GRANT EXECUTE ON FUNCTION public\\.${fn}\\([^)]*\\) TO service_role;`));
    }
    expect(sql).toMatch(/SET search_path = public, extensions/);
  });

  it('view laporan publik tidak lagi membuka nama pelapor', () => {
    const sql = read('20261212000003_public_reporter_name.sql')
      .split('\n')
      .filter((line) => !line.trim().startsWith('--'))
      .join('\n');
    expect(sql).toMatch(/'Warga'::text AS reporter_name/);
    expect(sql).not.toMatch(/display_name/);
  });
});
