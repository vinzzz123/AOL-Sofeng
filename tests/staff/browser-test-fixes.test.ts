import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';
import { createStaffUserUseCase, requestOtpUseCase, verifyOtpUseCase } from '@/application/auth';
import { isAppError } from '@/application/errors';
import { assignTaskUseCase, setEvidenceHiddenUseCase } from '@/application/staff-workflow';
import { validStartHours } from '@/domain/schedule';
import { embedNonHttpsImage } from '@/infrastructure/ai/evidence-images';
import { PhoneInUseError } from '@/infrastructure/repositories/contracts';
import { InMemoryKasusRepository } from '@/infrastructure/repositories/in-memory-kasus-repository';
import { InMemoryRateLimitRepository } from '@/infrastructure/repositories/rate-limiter';
import { StaffWriteError } from '@/infrastructure/repositories/staff-contracts';
import { SupabaseStaffRepository } from '@/infrastructure/repositories/supabase-staff-repository';
import { assessmentSchema, assignmentSchema, finishSchema, verificationSchema } from '@/lib/staff/schemas';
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

  it('migrasi perbaikan staf memakai LF, punya rollback, upsert verifikasi, cleanup mundur, cek koordinator, dan REVOKE/GRANT', () => {
    const sql = read('20261212000004_staff_workflow_fixes.sql');
    expect(sql).not.toContain('\r\n');
    expect(sql).toContain('-- Rollback:');
    expect(sql).toContain('SET search_path = public, extensions;');
    expect(sql).toContain('ON CONFLICT (kasus_id) DO UPDATE');
    expect(sql).toContain('DELETE FROM public.jadwal WHERE kasus_id = p_kasus_id');
    expect(sql).toContain('DELETE FROM public.penilaian WHERE kasus_id = p_kasus_id');
    expect(sql).toContain("RAISE EXCEPTION 'FORBIDDEN'");

    const oldSql = read('20261212000002_staff_workflow.sql');
    const functions = [...sql.matchAll(/CREATE OR REPLACE FUNCTION public\.(\w+)\(/g)].map((m) => m[1]);
    expect(functions).toEqual(['staff_assign', 'staff_submit_verification', 'staff_schedule', 'staff_change_status']);
    for (const fn of functions) {
      const revokeMatch = oldSql.match(new RegExp(`REVOKE ALL ON FUNCTION public\\.${fn}\\([^)]*\\) FROM PUBLIC, anon, authenticated;`));
      const grantMatch = oldSql.match(new RegExp(`GRANT EXECUTE ON FUNCTION public\\.${fn}\\([^)]*\\) TO service_role;`));
      expect(revokeMatch).not.toBeNull();
      expect(grantMatch).not.toBeNull();
      expect(sql).toContain(revokeMatch![0]);
      expect(sql).toContain(grantMatch![0]);
    }
  });
});

describe('Perbaikan review PR #3/#4: skema kosong dan validasi UUID repository', () => {
  it('finishSchema mengembalikan undefined untuk field opsional kosong dan bukan 0', () => {
    const empty = finishSchema.parse({ note: 'Sudah diperbaiki', actualDurationHours: '', actualCostRp: '' });
    expect(empty.actualDurationHours).toBeUndefined();
    expect(empty.actualCostRp).toBeUndefined();

    const whitespace = finishSchema.parse({ note: 'Sudah diperbaiki', actualDurationHours: '   ', actualCostRp: '  ' });
    expect(whitespace.actualDurationHours).toBeUndefined();
    expect(whitespace.actualCostRp).toBeUndefined();

    const explicitZero = finishSchema.parse({ note: 'Gotong royong', actualDurationHours: '2', actualCostRp: '0' });
    expect(explicitZero.actualDurationHours).toBe(2);
    expect(explicitZero.actualCostRp).toBe(0);
  });

  it('assessmentSchema tetap menolak string kosong pada field wajib biaya dan durasi', () => {
    const base = { materialsNeeded: 'Aspal dingin 2 sak', crewSizeNeeded: '1' };
    expect(assessmentSchema.safeParse({ ...base, estimatedDurationHours: '', estimatedCostRp: '500000' }).success).toBe(false);
    expect(assessmentSchema.safeParse({ ...base, estimatedDurationHours: '3', estimatedCostRp: '' }).success).toBe(false);
    expect(assessmentSchema.safeParse({ ...base, estimatedDurationHours: '3', estimatedCostRp: '0' }).success).toBe(true);
  });

  it('SupabaseStaffRepository menolak UUID tidak valid sebelum memanggil Supabase', async () => {
    const rpc = vi.fn();
    const from = vi.fn();
    const client = { rpc, from } as unknown as SupabaseClient;
    const repo = new SupabaseStaffRepository(client);
    const validUuid = '00000000-0000-4000-8000-000000000001';

    await expect(
      repo.assign({ kasusId: 'KS-0001', expectedStatus: 'DILAPORKAN', kind: 'verifikasi', petugasId: 'bukan-uuid', actorId: validUuid, note: null }),
    ).rejects.toMatchObject({ name: 'StaffWriteError', code: 'INVALID_WORKER' } satisfies Partial<StaffWriteError>);

    await expect(
      repo.assign({ kasusId: 'KS-0001', expectedStatus: 'DILAPORKAN', kind: 'verifikasi', petugasId: validUuid, actorId: 'koor-1', note: null }),
    ).rejects.toMatchObject({ name: 'StaffWriteError', code: 'FORBIDDEN' });

    await expect(
      repo.schedule({ kasusId: 'KS-0001', startIso: '2026-12-14T01:00:00Z', endIso: '2026-12-14T03:00:00Z', actorId: validUuid, workerIds: [validUuid, 'pet-2'] }),
    ).rejects.toMatchObject({ name: 'StaffWriteError', code: 'INVALID_WORKER' });

    await expect(repo.startRepair('KS-0001', 'pet-1')).rejects.toMatchObject({ name: 'StaffWriteError', code: 'INVALID_WORKER' });
    await expect(
      repo.finishRepair({
        kasusId: 'KS-0001',
        petugasId: 'pet-1',
        note: 'Beres',
        actualHours: null,
        actualCostRp: null,
        photo: { storagePath: 'selesai/p/f.jpg', mimeType: 'image/jpeg', sizeBytes: 100, exifStripped: true },
      }),
    ).rejects.toMatchObject({ name: 'StaffWriteError', code: 'INVALID_WORKER' });

    await expect(
      repo.submitVerification({
        kasusId: 'KS-0001',
        petugasId: 'pet-1',
        isValid: false,
        severity: null,
        durationHours: null,
        notes: null,
        rejectedReason: 'Tidak valid',
        lat: -6.2,
        lng: 106.78,
        distanceMeters: 10,
        gpsFlagged: false,
        photo: null,
      }),
    ).rejects.toMatchObject({ name: 'StaffWriteError', code: 'INVALID_WORKER' });

    await expect(
      repo.submitAssessment({ kasusId: 'KS-0001', petugasId: 'pet-1', durationHours: 2, costRp: 100000, materials: 'Semen', crewSize: 1, notes: null }),
    ).rejects.toMatchObject({ name: 'StaffWriteError', code: 'INVALID_WORKER' });

    await expect(
      repo.changeStatus({ kasusId: 'KS-0001', expectedStatus: 'DIJADWALKAN', to: 'DILAPORKAN', actorId: 'koor-1', reason: 'Cek ulang' }),
    ).rejects.toMatchObject({ name: 'StaffWriteError', code: 'FORBIDDEN' });

    await expect(
      repo.setEvidenceHidden({ kasusId: 'KS-0001', buktiId: 'foto-1', hidden: true, reason: 'Privat' }),
    ).rejects.toMatchObject({ name: 'StaffWriteError', code: 'INVALID_EVIDENCE' });

    expect(rpc).not.toHaveBeenCalled();
    expect(from).not.toHaveBeenCalled();
  });

  it('use case menerjemahkan penolakan UUID dari SupabaseStaffRepository menjadi AppError 400', async () => {
    const client = {
      rpc: vi.fn(),
      from: vi.fn((table: string) => {
        if (table !== 'kasus') throw new Error(`Unexpected table ${table}`);
        return {
          select: () => ({
            eq: () => ({
              maybeSingle: async () => ({
                data: {
                  id: 'KS-0001',
                  damage_type: 'jalan_rusak',
                  lat: -6.2,
                  lng: 106.78,
                  address_hint: null,
                  status: 'DILAPORKAN',
                  priority_score: 50,
                  priority_label: 'P3',
                  priority_reason: 'uji',
                  priority_source: 'baseline',
                  priority_locked_manual: false,
                  severity: null,
                  distinct_reporters: 1,
                  possible_duplicate_of: null,
                  duplicate_flag: 'none',
                  assigned_verifier_id: null,
                  assigned_estimator_id: null,
                  rejected_reason: null,
                  created_at: '2026-12-12T00:00:00Z',
                  updated_at: '2026-12-12T00:00:00Z',
                  verifikasi: null,
                  penilaian: null,
                  jadwal: null,
                },
                error: null,
              }),
            }),
          }),
        };
      }),
    } as unknown as SupabaseClient;

    const staff = new SupabaseStaffRepository(client);
    const mem = new InMemoryKasusRepository();
    const deps = { staff, repo: mem, aiRuns: mem };
    const koor = { id: '00000000-0000-4000-8000-000000000099', role: 'koordinator' as const, displayName: 'Koor' };

    await expect(assignTaskUseCase({ actor: koor, kasusId: 'KS-0001', workerIds: ['bukan-uuid'] }, deps)).rejects.toMatchObject({
      code: 'INVALID_WORKER',
      status: 400,
    });
    await expect(setEvidenceHiddenUseCase({ actor: koor, kasusId: 'KS-0001', evidenceId: 'bukan-uuid', hidden: true }, deps)).rejects.toMatchObject({
      code: 'INVALID_EVIDENCE',
      status: 400,
    });
    expect(client.rpc).not.toHaveBeenCalled();
  });
});

describe('Perbaikan audit komprehensif: OTP rate limit, duplikat HP staff, merged filter, dan migrasi 20261212000005', () => {
  it('requestOtpUseCase tidak mengaktifkan cooldown bila sendOtp gagal, lalu menguncinya setelah sukses', async () => {
    const rateLimiter = new InMemoryRateLimitRepository();
    await expect(
      requestOtpUseCase({
        phone: '08110000011',
        rateLimiter,
        sendOtp: async () => {
          throw new Error('SMS gateway mati');
        },
      }),
    ).rejects.toThrow(/SMS gateway mati/);

    const okRes = await requestOtpUseCase({
      phone: '08110000011',
      rateLimiter,
      sendOtp: async () => {},
    });
    expect(okRes.ok).toBe(true);

    await expect(
      requestOtpUseCase({
        phone: '08110000011',
        rateLimiter,
        sendOtp: async () => {},
      }),
    ).rejects.toMatchObject({ code: 'OTP_RATE_LIMITED', status: 429 });
  });

  it('createStaffUserUseCase melempar 409 PHONE_IN_USE dan rollback akun auth jika nomor HP sudah terpakai', async () => {
    const repo = new InMemoryKasusRepository();
    vi.spyOn(repo, 'createStaffProfile').mockRejectedValue(new PhoneInUseError());
    const deleteAuthUser = vi.fn(async () => {});
    const actor = makeUser('koor-1', 'koordinator');

    await expect(
      createStaffUserUseCase({
        actor,
        email: 'baru@laporrw.local',
        password: 'Password123',
        displayName: 'Petugas Baru',
        role: 'petugas',
        phone: '08110000011',
        createAuthUser: async () => ({ userId: 'auth-baru-1' }),
        deleteAuthUser,
        repo,
      }),
    ).rejects.toMatchObject({ code: 'PHONE_IN_USE', status: 409 });

    expect(deleteAuthUser).toHaveBeenCalledWith('auth-baru-1');
  });

  it('InMemoryKasusRepository.findActiveKasusNear mengabaikan kasus yang sudah ditandai merged', async () => {
    const repo = new InMemoryKasusRepository();
    const kMerged = await repo.createKasus({ damageType: 'jalan_rusak', lat: -6.2036, lng: 106.7805, duplicateFlag: 'merged' });
    const kOpen = await repo.createKasus({ damageType: 'jalan_rusak', lat: -6.2036, lng: 106.7805 });

    const near = await repo.findActiveKasusNear(-6.2036, 106.7805, 50, ['jalan_rusak']);
    expect(near.map((item) => item.kasusId)).toEqual([kOpen.id]);
    expect(near.some((item) => item.kasusId === kMerged.id)).toBe(false);
  });

  it('migrasi 20261212000005 menjaga prasyarat status, reset severity saat ditolak, dan izin RPC', () => {
    const sqlPath = path.join(process.cwd(), 'supabase/migrations/20261212000005_audit_fixes.sql');
    const sql = fs.readFileSync(sqlPath, 'utf8');
    expect(sql).toContain("severity = CASE WHEN p_is_valid THEN p_severity ELSE NULL END");
    expect(sql).toContain("RAISE EXCEPTION 'PREREQUISITE_MISSING';");
    expect(sql).toContain('REVOKE ALL ON FUNCTION public.staff_submit_verification(');
    expect(sql).toContain('REVOKE ALL ON FUNCTION public.staff_change_status(');
    expect(sql).toContain('GRANT EXECUTE ON FUNCTION public.staff_change_status(text, text, text, uuid, text) TO service_role;');
  });
});
