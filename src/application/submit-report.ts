import { RATE_LIMITS, UPLOAD_LIMITS } from '@/config/constants';
import { isWithinServiceArea } from '@/domain/geo';
import type { DamageType, KasusStatus, User, VerifiedUploadDescriptor } from '@/domain/types';
import { triggerAiAfterReportSaved } from '@/infrastructure/ai/hooks';
import type { AiService } from '@/infrastructure/ai/contracts';
import { computeBaselineUrgency } from '@/infrastructure/ai/stub-ai-service';
import type {
  AiRunRepository,
  KasusRepository,
  RateLimitRepository,
} from '@/infrastructure/repositories/contracts';
import { checkReportDailyLimit } from '@/infrastructure/repositories/rate-limiter';
import { AppError } from './errors';
import { verifyUploadToken } from './verify-upload';

export interface SubmitReportInput {
  actor: User;
  damageType: DamageType;
  description: string;
  lat: number;
  lng: number;
  addressHint?: string | null;
  attachmentTokens: string[];
}

export interface SubmitReportDeps {
  repo: KasusRepository;
  aiRuns: AiRunRepository;
  rateLimiter: RateLimitRepository;
  aiService?: AiService;
  scheduleBackground?: (task: () => Promise<void>) => void;
  signingSecret?: string;
}

export interface SubmitReportOutput {
  laporanId: string;
  kasusId: string;
  status: KasusStatus;
  createdAt: string;
  aiPending: boolean;
}

export async function submitReportUseCase(
  input: SubmitReportInput,
  deps: SubmitReportDeps,
): Promise<SubmitReportOutput> {
  const { actor } = input;

  if (actor.role !== 'warga') {
    throw new AppError('FORBIDDEN', 403, 'Hanya akun Warga yang dapat mengirim laporan kerusakan');
  }

  if (!actor.consentAcceptedAt) {
    throw new AppError(
      'CONSENT_REQUIRED',
      403,
      'Warga wajib menyetujui pernyataan privasi sebelum mengirim laporan',
    );
  }

  const cleanDescription = input.description.trim();
  if (cleanDescription.length < 3 || cleanDescription.length > 2000) {
    throw new AppError(
      'INVALID_DESCRIPTION',
      400,
      'Deskripsi kerusakan wajib diisi antara 3 sampai 2000 karakter',
    );
  }

  if (
    input.attachmentTokens.length < UPLOAD_LIMITS.minFiles ||
    input.attachmentTokens.length > UPLOAD_LIMITS.maxFiles
  ) {
    throw new AppError(
      'INVALID_ATTACHMENTS',
      400,
      `Lampiran bukti wajib ${UPLOAD_LIMITS.minFiles} sampai ${UPLOAD_LIMITS.maxFiles} file`,
    );
  }

  const areaCheck = isWithinServiceArea(input.lat, input.lng);
  if (!areaCheck.valid) {
    throw new AppError(
      'OUTSIDE_SERVICE_AREA',
      422,
      areaCheck.reason ?? 'Lokasi berada di luar batas wilayah layanan RW',
    );
  }

  // Verifikasi semua token bukti upload agar tidak bisa bypass /api/uploads/verify
  const verifiedAttachments: VerifiedUploadDescriptor[] = [];
  const seenPaths = new Set<string>();
  for (const token of input.attachmentTokens) {
    const descriptor = verifyUploadToken(token, deps.signingSecret);
    if (descriptor.uploadedBy !== actor.id) {
      throw new AppError('FORBIDDEN_ATTACHMENT', 403, 'Bukti unggahan bukan milik akun pelapor ini');
    }
    if (descriptor.stage !== 'laporan') {
      throw new AppError('INVALID_ATTACHMENT_STAGE', 400, 'Tahap bukti unggahan harus laporan');
    }
    if (descriptor.mediaKind === 'photo' && !descriptor.exifStripped) {
      throw new AppError('EXIF_NOT_STRIPPED', 400, 'Foto belum melalui pembersihan metadata EXIF');
    }
    if (
      descriptor.mediaKind === 'video' &&
      (descriptor.durationSeconds === null ||
        descriptor.durationSeconds > UPLOAD_LIMITS.maxVideoDurationSeconds)
    ) {
      throw new AppError('VIDEO_DURATION_EXCEEDED', 400, 'Durasi video melebihi batas 30 detik');
    }
    if (seenPaths.has(descriptor.storagePath)) {
      throw new AppError('DUPLICATE_ATTACHMENT', 400, 'File bukti yang sama tidak boleh dilampirkan dua kali');
    }
    seenPaths.add(descriptor.storagePath);
    verifiedAttachments.push(descriptor);
  }

  const usedPaths = (await deps.repo.findUsedStoragePaths?.([...seenPaths])) ?? [];
  if (usedPaths.length > 0) {
    throw new AppError(
      'ATTACHMENT_ALREADY_USED',
      409,
      'Token bukti unggahan sudah pernah digunakan pada laporan lain',
    );
  }

  // FR-05: batasi maksimal 5 laporan per nomor HP per hari
  const limitSubject = actor.phone ?? actor.id;
  const limit = await checkReportDailyLimit(deps.rateLimiter, limitSubject);
  if (!limit.allowed) {
    throw new AppError(
      'DAILY_REPORT_LIMIT_EXCEEDED',
      429,
      `Batas maksimal ${RATE_LIMITS.reportsPerPhonePerDay} laporan per hari untuk nomor HP ini telah tercapai`,
      { retryAfterSeconds: limit.retryAfterSeconds },
    );
  }

  const nowIso = new Date().toISOString();
  const initialUrgency = computeBaselineUrgency({
    kasusId: 'NEW',
    damageType: input.damageType,
    description: cleanDescription,
    severity: null,
    distinctReporters: 1,
    createdAt: nowIso,
  });

  // Simpan kasus & laporan terlebih dahulu agar warga langsung menerima ID (NFR-03, NFR-07)
  const kasus = await deps.repo.createKasus({
    damageType: input.damageType,
    lat: input.lat,
    lng: input.lng,
    addressHint: input.addressHint?.trim() || null,
    priorityScore: initialUrgency.score,
    priorityLabel: initialUrgency.label,
    priorityReason: initialUrgency.reason,
    prioritySource: 'baseline',
  });

  let laporanId: string | undefined;
  let laporanCreatedAt: string;
  try {
    const laporan = await deps.repo.createLaporan({
      kasusId: kasus.id,
      reporterId: actor.id,
      damageType: input.damageType,
      description: cleanDescription,
      lat: input.lat,
      lng: input.lng,
    });
    laporanId = laporan.id;
    laporanCreatedAt = laporan.createdAt;

    for (const attachment of verifiedAttachments) {
      await deps.repo.addBukti({
        kasusId: kasus.id,
        laporanId: laporan.id,
        stage: 'laporan',
        mediaKind: attachment.mediaKind,
        mimeType: attachment.mimeType,
        storagePath: attachment.storagePath,
        sizeBytes: attachment.sizeBytes,
        durationSeconds: attachment.durationSeconds,
        exifStripped: attachment.exifStripped,
        uploadedBy: actor.id,
      });
    }

    await deps.repo.addStatusEvent({
      kasusId: kasus.id,
      fromStatus: null,
      toStatus: 'DILAPORKAN',
      actorId: actor.id,
      actorRole: 'warga',
      note: 'Laporan baru diterima sistem',
    });
  } catch (err) {
    await deps.repo.rollbackReportCreation?.({ kasusId: kasus.id, laporanId }).catch(() => {});
    const msg = err instanceof Error ? err.message : '';
    if (msg.includes('bukti_storage_path_key') || msg.includes('sudah digunakan')) {
      throw new AppError(
        'ATTACHMENT_ALREADY_USED',
        409,
        'Token bukti unggahan sudah pernah digunakan pada laporan lain',
      );
    }
    throw err;
  }

  await deps.rateLimiter.recordEvent('report_daily', limitSubject);

  const savedLaporanId = laporanId;
  const runBackground = async (): Promise<void> => {
    try {
      await triggerAiAfterReportSaved({
        laporanId: savedLaporanId,
        kasusId: kasus.id,
        deps: {
          repo: deps.repo,
          aiRuns: deps.aiRuns,
          aiService: deps.aiService,
        },
      });
    } catch {
      // NFR-07: kegagalan hook background AI tidak boleh membatalkan laporan tersimpan
    }
  };

  if (deps.scheduleBackground) {
    deps.scheduleBackground(runBackground);
  } else {
    void runBackground();
  }

  return {
    laporanId: savedLaporanId,
    kasusId: kasus.id,
    status: 'DILAPORKAN',
    createdAt: laporanCreatedAt,
    aiPending: true,
  };
}
