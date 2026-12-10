import { createHmac, randomUUID, timingSafeEqual } from 'node:crypto';
import { UPLOAD_LIMITS } from '@/config/constants';
import { validateAndSanitizeUpload, validateFileSize } from '@/domain/media';
import type {
  MediaStage,
  SupportedMediaMime,
  User,
  VerifiedUploadDescriptor,
} from '@/domain/types';
import { AppError } from './errors';

const MIME_TO_EXT: Record<SupportedMediaMime, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'video/mp4': 'mp4',
};

const ALL_ALLOWED_MIMES = new Set<string>([
  ...UPLOAD_LIMITS.allowedImageMimes,
  ...UPLOAD_LIMITS.allowedVideoMimes,
]);

function getSigningSecret(): string {
  const secret = process.env.UPLOAD_SIGNING_SECRET ?? process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (secret && secret.length >= 16) {
    return secret;
  }
  if (process.env.NODE_ENV === 'test') {
    return 'test-only-upload-signing-secret-32chars';
  }
  throw new AppError(
    'CONFIG_ERROR',
    500,
    'UPLOAD_SIGNING_SECRET atau SUPABASE_SERVICE_ROLE_KEY belum dikonfigurasi',
  );
}

export function signUploadToken(
  descriptor: VerifiedUploadDescriptor,
  secret: string = getSigningSecret(),
): string {
  const payload = Buffer.from(JSON.stringify(descriptor), 'utf8').toString('base64url');
  const sig = createHmac('sha256', secret).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

export function verifyUploadToken(
  token: string,
  secret: string = getSigningSecret(),
): VerifiedUploadDescriptor {
  const parts = token.split('.');
  if (parts.length !== 2) {
    throw new AppError('INVALID_UPLOAD_TOKEN', 400, 'Token bukti upload tidak valid');
  }

  const [payload, providedSig] = parts as [string, string];
  const expectedSig = createHmac('sha256', secret).update(payload).digest('base64url');

  const bufA = Buffer.from(providedSig, 'utf8');
  const bufB = Buffer.from(expectedSig, 'utf8');
  if (bufA.length !== bufB.length || !timingSafeEqual(bufA, bufB)) {
    throw new AppError('INVALID_UPLOAD_TOKEN', 400, 'Tanda tangan token bukti upload tidak valid');
  }

  let parsed: VerifiedUploadDescriptor;
  try {
    parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as VerifiedUploadDescriptor;
  } catch {
    throw new AppError('INVALID_UPLOAD_TOKEN', 400, 'Payload token bukti upload rusak');
  }

  if (!parsed || typeof parsed.exp !== 'number' || parsed.exp <= Date.now()) {
    throw new AppError('UPLOAD_TOKEN_EXPIRED', 400, 'Token bukti upload sudah kedaluwarsa, silakan unggah ulang');
  }

  return parsed;
}

export async function signUploadUrlUseCase(params: {
  actor: User;
  mimeType: string;
  sizeBytes: number;
  stage?: MediaStage;
  createSignedUploadUrl: (
    stagingPath: string,
  ) => Promise<{ signedUrl: string; token: string; path: string }>;
}): Promise<{
  bucket: string;
  stagingPath: string;
  signedUrl: string;
  token: string;
}> {
  const stage: MediaStage = params.stage ?? 'laporan';

  if (params.actor.role === 'warga' && stage !== 'laporan') {
    throw new AppError('FORBIDDEN', 403, 'Warga hanya dapat mengunggah bukti untuk tahap laporan');
  }

  if (!ALL_ALLOWED_MIMES.has(params.mimeType)) {
    throw new AppError(
      'UNSUPPORTED_MEDIA_TYPE',
      400,
      'Format file tidak didukung; gunakan JPG, PNG, WebP, atau MP4',
    );
  }

  const typedMime = params.mimeType as SupportedMediaMime;
  const sizeCheck = validateFileSize(typedMime, params.sizeBytes);
  if (!sizeCheck.valid) {
    throw new AppError('FILE_TOO_LARGE', 400, sizeCheck.reason ?? 'Ukuran file melebihi batas');
  }

  const ext = MIME_TO_EXT[typedMime];
  const stagingPath = `${params.actor.id}/${randomUUID()}.${ext}`;
  const signed = await params.createSignedUploadUrl(stagingPath);

  return {
    bucket: UPLOAD_LIMITS.stagingBucket,
    stagingPath: signed.path || stagingPath,
    signedUrl: signed.signedUrl,
    token: signed.token,
  };
}

export async function verifyUploadedFileUseCase(params: {
  actor: User;
  stagingPath: string;
  stage?: MediaStage;
  declaredMimeType?: string | null;
  downloadStaging: (stagingPath: string) => Promise<Uint8Array>;
  uploadCleanMedia: (
    finalPath: string,
    bytes: Uint8Array,
    mimeType: SupportedMediaMime,
  ) => Promise<void>;
  removeStaging: (stagingPath: string) => Promise<void>;
  signingSecret?: string;
}): Promise<{
  storagePath: string;
  stage: MediaStage;
  mediaKind: 'photo' | 'video';
  mimeType: SupportedMediaMime;
  sizeBytes: number;
  durationSeconds: number | null;
  exifStripped: boolean;
  verificationToken: string;
}> {
  const stage: MediaStage = params.stage ?? 'laporan';
  if (params.actor.role === 'warga' && stage !== 'laporan') {
    throw new AppError('FORBIDDEN', 403, 'Warga hanya dapat memverifikasi bukti laporan');
  }

  const cleanStagingPath = params.stagingPath.trim();
  const prefix = `${params.actor.id}/`;
  const relativeName = cleanStagingPath.startsWith(prefix)
    ? cleanStagingPath.slice(prefix.length)
    : '';
  if (!/^[a-zA-Z0-9_-]+\.[a-zA-Z0-9]+$/.test(relativeName)) {
    throw new AppError('FORBIDDEN_PATH', 403, 'Path file staging tidak valid untuk pengguna ini');
  }

  const rawBytes = await params.downloadStaging(cleanStagingPath);

  let sanitized;
  try {
    sanitized = validateAndSanitizeUpload({
      bytes: rawBytes,
      declaredMimeType: params.declaredMimeType,
    });
  } catch (err) {
    await params.removeStaging(cleanStagingPath).catch(() => {});
    const message = err instanceof Error ? err.message : 'File unggahan gagal validasi';
    throw new AppError('INVALID_MEDIA', 422, message);
  }

  const ext = MIME_TO_EXT[sanitized.mimeType];
  const finalPath = `${stage}/${params.actor.id}/${randomUUID()}.${ext}`;

  await params.uploadCleanMedia(finalPath, sanitized.sanitizedBytes, sanitized.mimeType);
  await params.removeStaging(cleanStagingPath).catch(() => {});

  const descriptor: VerifiedUploadDescriptor = {
    storagePath: finalPath,
    stage,
    mediaKind: sanitized.mediaKind,
    mimeType: sanitized.mimeType,
    sizeBytes: sanitized.sizeBytes,
    durationSeconds: sanitized.durationSeconds,
    exifStripped: sanitized.exifStripped,
    uploadedBy: params.actor.id,
    exp: Date.now() + UPLOAD_LIMITS.signedUploadTokenTtlSeconds * 1000,
  };

  const verificationToken = signUploadToken(descriptor, params.signingSecret);

  return {
    storagePath: descriptor.storagePath,
    stage: descriptor.stage,
    mediaKind: descriptor.mediaKind,
    mimeType: descriptor.mimeType,
    sizeBytes: descriptor.sizeBytes,
    durationSeconds: descriptor.durationSeconds,
    exifStripped: descriptor.exifStripped,
    verificationToken,
  };
}
