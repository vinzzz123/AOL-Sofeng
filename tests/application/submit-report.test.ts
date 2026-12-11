import { describe, expect, it } from 'vitest';
import {
  createStaffUserUseCase,
  normalizePhoneNumber,
  requestOtpUseCase,
  verifyOtpUseCase,
} from '@/application/auth';
import { submitReportUseCase } from '@/application/submit-report';
import { signUploadToken, verifyUploadedFileUseCase } from '@/application/verify-upload';
import type { User } from '@/domain/types';
import type { AiService } from '@/infrastructure/ai/contracts';
import { StubAiService } from '@/infrastructure/ai/stub-ai-service';
import { InMemoryKasusRepository } from '@/infrastructure/repositories/in-memory-kasus-repository';
import { InMemoryRateLimitRepository } from '@/infrastructure/repositories/rate-limiter';

function makeMinimalValidPng(): Uint8Array {
  const sig = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  const ihdr = [0, 0, 0, 13, 73, 72, 68, 82, ...new Array(13).fill(1), 0, 0, 0, 0];
  const idat = [0, 0, 0, 4, 73, 68, 65, 84, 1, 2, 3, 4, 0, 0, 0, 0];
  const iend = [0, 0, 0, 0, 73, 69, 78, 68, 0, 0, 0, 0];
  return new Uint8Array([...sig, ...ihdr, ...idat, ...iend]);
}

function makeWarga(id: string, phone: string, consentAcceptedAt: string | null = '2026-12-10T00:00:00.000Z'): User {
  const now = new Date().toISOString();
  return {
    id,
    phone,
    email: null,
    displayName: 'Warga Uji',
    role: 'warga',
    consentAcceptedAt,
    isActive: true,
    createdAt: now,
    updatedAt: now,
  };
}

const stubAi = new StubAiService();

describe('Application Auth, Upload Verification & SubmitReport', () => {
  it('menormalkan nomor HP Indonesia dan menegakkan consent + default displayName (FR-01, FR-02, FR-67)', async () => {
    expect(normalizePhoneNumber('0811-0000-011')).toBe('+628110000011');
    expect(normalizePhoneNumber('628110000011')).toBe('+628110000011');
    expect(() => normalizePhoneNumber('123')).toThrow();

    const repo = new InMemoryKasusRepository();
    const limiter = new InMemoryRateLimitRepository();

    await requestOtpUseCase({
      phone: '08110000011',
      rateLimiter: limiter,
      sendOtp: async () => {},
    });

    // Cooldown 60 detik langsung menahan request kedua
    await expect(
      requestOtpUseCase({
        phone: '+628110000011',
        rateLimiter: limiter,
        sendOtp: async () => {},
      }),
    ).rejects.toMatchObject({ status: 429, code: 'OTP_RATE_LIMITED' });

    // Login pertama wajib menyetujui consent
    await expect(
      verifyOtpUseCase({
        phone: '08110000011',
        token: '123456',
        consentAccepted: false,
        verifyOtp: async () => ({ userId: 'warga-1' }),
        repo,
      }),
    ).rejects.toMatchObject({ status: 400, code: 'CONSENT_REQUIRED' });

    // Nama kosong otomatis menjadi "Warga"
    const verified = await verifyOtpUseCase({
      phone: '08110000011',
      token: '123456',
      displayName: '   ',
      consentAccepted: true,
      verifyOtp: async () => ({ userId: 'warga-1' }),
      repo,
    });
    expect(verified.user.role).toBe('warga');
    expect(verified.user.displayName).toBe('Warga');

    // Akun warga yang dinonaktifkan (isActive = false) tidak boleh aktif kembali lewat OTP
    repo.seedUser({
      id: 'warga-inactive',
      phone: '+628110000099',
      email: null,
      displayName: 'Warga Nonaktif',
      role: 'warga',
      consentAcceptedAt: '2026-12-10T00:00:00.000Z',
      isActive: false,
      createdAt: '2026-12-10T00:00:00.000Z',
      updatedAt: '2026-12-10T00:00:00.000Z',
    });
    let signedOutInactive = false;
    await expect(
      verifyOtpUseCase({
        phone: '08110000099',
        token: '123456',
        consentAccepted: true,
        verifyOtp: async () => ({ userId: 'warga-inactive' }),
        signOut: async () => {
          signedOutInactive = true;
        },
        repo,
      }),
    ).rejects.toMatchObject({ status: 403, code: 'ACCOUNT_INACTIVE' });
    expect(signedOutInactive).toBe(true);
  });

  it('membatasi pembuatan akun staff hanya oleh koordinator (FR-04)', async () => {
    const repo = new InMemoryKasusRepository();
    const petugas: User = {
      id: 'petugas-1',
      phone: null,
      email: 'p1@laporrw.local',
      displayName: 'Petugas 1',
      role: 'petugas',
      consentAcceptedAt: '2026-12-10T00:00:00.000Z',
      isActive: true,
      createdAt: '2026-12-10T00:00:00.000Z',
      updatedAt: '2026-12-10T00:00:00.000Z',
    };
    const koordinator: User = { ...petugas, id: 'boss-1', email: 'boss@laporrw.local', role: 'koordinator' };

    await expect(
      createStaffUserUseCase({
        actor: petugas,
        email: 'baru@laporrw.local',
        password: 'Password123',
        displayName: 'Baru',
        role: 'petugas',
        createAuthUser: async () => ({ userId: 'u-1' }),
        deleteAuthUser: async () => {},
        repo,
      }),
    ).rejects.toMatchObject({ status: 403 });

    // Rollback auth user jika insert profil gagal
    let deletedUserId: string | null = null;
    await expect(
      createStaffUserUseCase({
        actor: koordinator,
        email: 'baru@laporrw.local',
        password: 'Password123',
        displayName: 'Baru',
        role: 'petugas',
        createAuthUser: async () => ({ userId: 'u-rollback' }),
        deleteAuthUser: async (id) => {
          deletedUserId = id;
        },
        repo: {
          ...repo,
          createStaffProfile: async () => {
            throw new Error('DB down');
          },
        } as unknown as InMemoryKasusRepository,
      }),
    ).rejects.toThrow('DB down');
    expect(deletedUserId).toBe('u-rollback');
  });

  it('menyimpan laporan segera, menjalankan AI merge di background, dan menolak lokasi di luar wilayah serta > 5 laporan/hari', async () => {
    const repo = new InMemoryKasusRepository();
    const limiter = new InMemoryRateLimitRepository();
    const wargaA = makeWarga('warga-a', '+628110000011');
    const wargaB = makeWarga('warga-b', '+628110000012');
    repo.seedUser(wargaA);
    repo.seedUser(wargaB);

    const pngBytes = makeMinimalValidPng();
    const verifiedUploadA = await verifyUploadedFileUseCase({
      actor: wargaA,
      stagingPath: `${wargaA.id}/foto-a.png`,
      downloadStaging: async () => pngBytes,
      uploadCleanMedia: async () => {},
      removeStaging: async () => {},
    });

    const verifiedUploadB = await verifyUploadedFileUseCase({
      actor: wargaB,
      stagingPath: `${wargaB.id}/foto-b.png`,
      downloadStaging: async () => pngBytes,
      uploadCleanMedia: async () => {},
      removeStaging: async () => {},
    });

    // Lokasi di luar wilayah ditolak (FR-12)
    await expect(
      submitReportUseCase(
        {
          actor: wargaA,
          damageType: 'jalan_rusak',
          description: 'Lubang besar di luar RW',
          lat: -6.35,
          lng: 106.7825,
          attachmentTokens: [verifiedUploadA.verificationToken],
        },
        { repo, aiRuns: repo, rateLimiter: limiter, scheduleBackground: () => {} },
      ),
    ).rejects.toMatchObject({ status: 422, code: 'OUTSIDE_SERVICE_AREA' });

    // Token milik warga B tidak boleh dipakai warga A
    await expect(
      submitReportUseCase(
        {
          actor: wargaA,
          damageType: 'jalan_rusak',
          description: 'Lubang besar di Jalan Anggrek',
          lat: -6.2005,
          lng: 106.7825,
          attachmentTokens: [verifiedUploadB.verificationToken],
        },
        { repo, aiRuns: repo, rateLimiter: limiter, scheduleBackground: () => {} },
      ),
    ).rejects.toMatchObject({ status: 403, code: 'FORBIDDEN_ATTACHMENT' });

    // Submit laporan 1 dari warga A
    const pendingTasks: Array<() => Promise<void>> = [];
    const res1 = await submitReportUseCase(
      {
        actor: wargaA,
        damageType: 'jalan_rusak',
        description: 'Lubang aspal dalam di Jalan Anggrek 12',
        lat: -6.2005,
        lng: 106.7825,
        attachmentTokens: [verifiedUploadA.verificationToken],
      },
      {
        repo,
        aiRuns: repo,
        rateLimiter: limiter,
        scheduleBackground: (fn) => pendingTasks.push(fn),
      },
    );
    expect(res1.laporanId).toBe('LP-0001');
    expect(res1.kasusId).toBe('KS-0001');
    expect(res1.status).toBe('DILAPORKAN');
    for (const task of pendingTasks.splice(0)) {
      await task();
    }

    // Submit laporan 2 dari warga B dengan mock AI yang memutuskan merge ke KS-0001
    const mockMergeAi: AiService = {
      async checkDuplicate(input) {
        return {
          verdict: 'merge',
          kasusId: input.candidates[0]?.kasusId ?? null,
          confidence: 0.92,
          reason: 'Titik lubang sama persis',
          model: 'mock-claude',
          latencyMs: 120,
          inputTokens: 100,
          outputTokens: 30,
          estimatedCostUsd: 0.001,
          usedFallback: false,
          valid: true,
          errorCode: null,
          aiAnswer: 'same',
        };
      },
      async scoreUrgency() {
        return {
          score: 78,
          label: 'P1',
          reason: '2 warga melapor lubang dalam',
          source: 'ai',
          dangerScore: 80,
          estimatedSeverity: 3,
          model: 'mock-claude',
          latencyMs: 100,
          inputTokens: 90,
          outputTokens: 25,
          estimatedCostUsd: 0.001,
          usedFallback: false,
          valid: true,
          errorCode: null,
        };
      },
      explainSchedule: () => stubAi.explainSchedule(),
      summariseHotspots: (input) => stubAi.summariseHotspots(input),
    };

    const res2 = await submitReportUseCase(
      {
        actor: wargaB,
        damageType: 'jalan_rusak',
        description: 'Lubang yang sama di Jalan Anggrek dekat no 12',
        lat: -6.20051,
        lng: 106.78251,
        attachmentTokens: [verifiedUploadB.verificationToken],
      },
      {
        repo,
        aiRuns: repo,
        rateLimiter: limiter,
        aiService: mockMergeAi,
        scheduleBackground: (fn) => pendingTasks.push(fn),
      },
    );
    for (const task of pendingTasks.splice(0)) {
      await task();
    }

    const updatedKasus1 = await repo.getKasusById(res1.kasusId);
    expect(updatedKasus1?.distinctReporters).toBe(2);
    expect(updatedKasus1?.priorityLabel).toBe('P1');
    const provKasus2 = await repo.getKasusById(res2.kasusId);
    expect(provKasus2?.status).toBe('DITOLAK');
    expect(provKasus2?.duplicateFlag).toBe('merged');

    // Replay token bukti yang sudah pernah dipakai harus ditolak 409 tanpa membuat kasus/laporan yatim
    await expect(
      submitReportUseCase(
        {
          actor: wargaA,
          damageType: 'jalan_rusak',
          description: 'Mencoba replay token bukti yang sudah dipakai',
          lat: -6.2005,
          lng: 106.7825,
          attachmentTokens: [verifiedUploadA.verificationToken],
        },
        { repo, aiRuns: repo, rateLimiter: limiter, scheduleBackground: () => {} },
      ),
    ).rejects.toMatchObject({ status: 409, code: 'ATTACHMENT_ALREADY_USED' });
    expect(await repo.getKasusById('KS-0003')).toBeNull();

    // Uji batas 5 laporan per nomor HP per hari untuk warga A (sudah kirim 1, kirim 4 lagi -> ke-6 ditolak 429)
    for (let i = 0; i < 4; i += 1) {
      const token = signUploadToken({
        storagePath: `laporan/${wargaA.id}/file-${i}.jpg`,
        stage: 'laporan',
        mediaKind: 'photo',
        mimeType: 'image/jpeg',
        sizeBytes: 1000,
        durationSeconds: null,
        exifStripped: true,
        uploadedBy: wargaA.id,
        exp: Date.now() + 60_000,
      });
      await submitReportUseCase(
        {
          actor: wargaA,
          damageType: 'sampah_menumpuk',
          description: `Laporan tambahan ke-${i + 2} di lokasi berbeda`,
          lat: -6.1975,
          lng: 106.7865,
          attachmentTokens: [token],
        },
        { repo, aiRuns: repo, rateLimiter: limiter, scheduleBackground: () => {} },
      );
    }

    const sixthToken = signUploadToken({
      storagePath: `laporan/${wargaA.id}/file-6.jpg`,
      stage: 'laporan',
      mediaKind: 'photo',
      mimeType: 'image/jpeg',
      sizeBytes: 1000,
      durationSeconds: null,
      exifStripped: true,
      uploadedBy: wargaA.id,
      exp: Date.now() + 60_000,
    });
    await expect(
      submitReportUseCase(
        {
          actor: wargaA,
          damageType: 'sampah_menumpuk',
          description: 'Laporan ke-6 harus ditolak rate limit',
          lat: -6.1975,
          lng: 106.7865,
          attachmentTokens: [sixthToken],
        },
        { repo, aiRuns: repo, rateLimiter: limiter, scheduleBackground: () => {} },
      ),
    ).rejects.toMatchObject({ status: 429, code: 'DAILY_REPORT_LIMIT_EXCEEDED' });
  });
});
