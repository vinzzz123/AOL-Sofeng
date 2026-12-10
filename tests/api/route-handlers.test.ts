import { NextRequest } from 'next/server';
import { describe, expect, it, vi } from 'vitest';
import { handleRouteError } from '@/app/api/_lib/http';
import { signUploadToken, signUploadUrlUseCase, verifyUploadToken, verifyUploadedFileUseCase } from '@/application/verify-upload';
import { GET as getKasusList } from '@/app/api/kasus/route';
import { GET as getKasusDetail } from '@/app/api/kasus/[id]/route';
import { GET as getMeLaporan } from '@/app/api/me/laporan/route';
import { POST as postLaporan } from '@/app/api/laporan/route';
import { POST as postOtpRequest } from '@/app/api/auth/otp/request/route';
import { POST as postOtpVerify } from '@/app/api/auth/otp/verify/route';
import { POST as postStaffLogin } from '@/app/api/auth/staff/login/route';
import { POST as postStaffUsers } from '@/app/api/staff/users/route';
import { POST as postUploadsSign } from '@/app/api/uploads/sign/route';
import { POST as postUploadsVerify } from '@/app/api/uploads/verify/route';
import type { User } from '@/domain/types';

const wargaUser: User = {
  id: '00000000-0000-4000-8000-000000000011',
  phone: '+628110000011',
  email: null,
  displayName: 'Warga',
  role: 'warga',
  consentAcceptedAt: '2026-12-10T00:00:00.000Z',
  isActive: true,
  createdAt: '2026-12-10T00:00:00.000Z',
  updatedAt: '2026-12-10T00:00:00.000Z',
};

describe('API Route Handlers & Trust Boundaries', () => {
  it('menolak format ID kasus yang tidak valid pada GET /api/kasus/[id]', async () => {
    const req = new NextRequest('http://localhost/api/kasus/bad-id');
    const res = await getKasusDetail(req, { params: Promise.resolve({ id: 'bad-id' }) });
    expect(res.status).toBe(400);
    const json = (await res.json()) as { error: { code: string } };
    expect(json.error.code).toBe('INVALID_KASUS_ID');
  });

  it('menolak parameter filter atau paginasi tidak valid pada GET /api/kasus', async () => {
    const req = new NextRequest('http://localhost/api/kasus?page=0&damageType=tidak_ada');
    const res = await getKasusList(req);
    expect(res.status).toBe(400);
    const json = (await res.json()) as { error: { code: string } };
    expect(json.error.code).toBe('VALIDATION_ERROR');
  });

  it('menolak JSON rusak pada POST /api/laporan dan mengembalikan 503 rapi bila Supabase belum dikonfigurasi', async () => {
    const badJsonReq = new Request('http://localhost/api/laporan', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{bad-json',
    });
    const badRes = await postLaporan(badJsonReq);
    expect(badRes.status).toBe(400);

    const validShapeReq = new Request('http://localhost/api/auth/otp/request', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ phone: '08110000011' }),
    });
    const noEnvRes = await postOtpRequest(validShapeReq);
    expect(noEnvRes.status).toBe(503);
    const noEnvJson = (await noEnvRes.json()) as { error: { code: string } };
    expect(noEnvJson.error.code).toBe('SUPABASE_NOT_CONFIGURED');

    // Query string kosong pada GET /api/kasus?status=&damageType= tidak boleh gagal validasi enum
    const emptyFilterReq = new NextRequest('http://localhost/api/kasus?status=&damageType=&priority=');
    const emptyFilterRes = await getKasusList(emptyFilterReq);
    expect(emptyFilterRes.status).toBe(503);

    // Route auth/upload/me mengembalikan 400 untuk payload tidak valid dan 503 rapi tanpa env Supabase
    const badOtpVerify = await postOtpVerify(
      new Request('http://localhost/api/auth/otp/verify', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ phone: '12', token: '1' }),
      }),
    );
    expect(badOtpVerify.status).toBe(400);

    const noEnvOtpVerify = await postOtpVerify(
      new Request('http://localhost/api/auth/otp/verify', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ phone: '08110000011', token: '123456', consentAccepted: true }),
      }),
    );
    expect(noEnvOtpVerify.status).toBe(503);

    const noEnvStaffLogin = await postStaffLogin(
      new Request('http://localhost/api/auth/staff/login', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ email: 'staff@laporrw.local', password: 'Password123' }),
      }),
    );
    expect(noEnvStaffLogin.status).toBe(503);

    const noEnvStaffUsers = await postStaffUsers(
      new Request('http://localhost/api/staff/users', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          email: 'p@laporrw.local',
          password: 'Password123',
          displayName: 'Petugas Baru',
          role: 'petugas',
        }),
      }),
    );
    expect(noEnvStaffUsers.status).toBe(503);

    const noEnvSign = await postUploadsSign(
      new Request('http://localhost/api/uploads/sign', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ mimeType: 'image/jpeg', sizeBytes: 1024, stage: 'laporan' }),
      }),
    );
    expect(noEnvSign.status).toBe(503);

    const noEnvVerify = await postUploadsVerify(
      new Request('http://localhost/api/uploads/verify', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ stagingPath: `${wargaUser.id}/sample.jpg` }),
      }),
    );
    expect(noEnvVerify.status).toBe(503);

    const noEnvMe = await getMeLaporan();
    expect(noEnvMe.status).toBe(503);

    // handleRouteError tidak boleh membocorkan detail error internal SQL/stack ke klien
    const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const leaked = handleRouteError(new Error('FATAL: password authentication failed for postgres'));
    errSpy.mockRestore();
    expect(leaked.status).toBe(500);
    const leakedBody = (await leaked.json()) as { error: { code: string; message: string } };
    expect(leakedBody.error.code).toBe('INTERNAL_ERROR');
    expect(leakedBody.error.message).not.toContain('postgres');
  });

  it('menolak path traversal staging, stage terlarang untuk warga, dan token upload yang dimodifikasi', async () => {
    await expect(
      signUploadUrlUseCase({
        actor: wargaUser,
        mimeType: 'image/jpeg',
        sizeBytes: 1024,
        stage: 'verifikasi',
        createSignedUploadUrl: async (path) => ({ signedUrl: 'https://x', token: 't', path }),
      }),
    ).rejects.toMatchObject({ status: 403, code: 'FORBIDDEN' });

    for (const badPath of [
      '../other/foto.jpg',
      `${wargaUser.id}/../other/foto.jpg`,
      `${wargaUser.id}/nested/foto.jpg`,
      'other-user/foto.jpg',
    ]) {
      await expect(
        verifyUploadedFileUseCase({
          actor: wargaUser,
          stagingPath: badPath,
          downloadStaging: async () => new Uint8Array(),
          uploadCleanMedia: async () => {},
          removeStaging: async () => {},
        }),
      ).rejects.toMatchObject({ status: 403, code: 'FORBIDDEN_PATH' });
    }

    const token = signUploadToken({
      storagePath: `laporan/${wargaUser.id}/ok.jpg`,
      stage: 'laporan',
      mediaKind: 'photo',
      mimeType: 'image/jpeg',
      sizeBytes: 1024,
      durationSeconds: null,
      exifStripped: true,
      uploadedBy: wargaUser.id,
      exp: Date.now() + 60_000,
    });
    const tampered = `${token.slice(0, -4)}AAAA`;
    expect(() => verifyUploadToken(tampered)).toThrow(/Tanda tangan/);

    const expired = signUploadToken({
      storagePath: `laporan/${wargaUser.id}/ok.jpg`,
      stage: 'laporan',
      mediaKind: 'photo',
      mimeType: 'image/jpeg',
      sizeBytes: 1024,
      durationSeconds: null,
      exifStripped: true,
      uploadedBy: wargaUser.id,
      exp: Date.now() - 1000,
    });
    expect(() => verifyUploadToken(expired)).toThrow(/kedaluwarsa/);
  });
});
