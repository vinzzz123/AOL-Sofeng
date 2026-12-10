import { NextRequest } from 'next/server';
import { describe, expect, it } from 'vitest';
import { signUploadToken, signUploadUrlUseCase, verifyUploadToken, verifyUploadedFileUseCase } from '@/application/verify-upload';
import { GET as getKasusList } from '@/app/api/kasus/route';
import { GET as getKasusDetail } from '@/app/api/kasus/[id]/route';
import { POST as postLaporan } from '@/app/api/laporan/route';
import { POST as postOtpRequest } from '@/app/api/auth/otp/request/route';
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
