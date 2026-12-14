import { UPLOAD_LIMITS } from '@/config/constants';

export type MediaKind = 'photo' | 'video';

const IMAGE_MIMES: readonly string[] = UPLOAD_LIMITS.allowedImageMimes;
const VIDEO_MIMES: readonly string[] = UPLOAD_LIMITS.allowedVideoMimes;
const mb = (bytes: number) => Math.round(bytes / (1024 * 1024));

export function mediaKind(mime: string): MediaKind | null {
  if (IMAGE_MIMES.includes(mime)) return 'photo';
  if (VIDEO_MIMES.includes(mime)) return 'video';
  return null;
}

/** Pemeriksaan di browser agar warga cepat tahu masalahnya; server tetap memeriksa ulang (FR-14). */
export function validateMedia(file: { name?: string; type: string; size: number }, durationSeconds?: number | null): string | null {
  const kind = mediaKind(file.type);
  if (!kind) return 'Format tidak didukung. Gunakan foto JPG, PNG, WebP atau video MP4.';
  if (kind === 'photo' && file.size > UPLOAD_LIMITS.maxImageBytes) return `Foto terlalu besar (maks ${mb(UPLOAD_LIMITS.maxImageBytes)} MB).`;
  if (kind === 'video') {
    if (file.size > UPLOAD_LIMITS.maxVideoBytes) return `Video terlalu besar (maks ${mb(UPLOAD_LIMITS.maxVideoBytes)} MB).`;
    if (durationSeconds != null && durationSeconds > UPLOAD_LIMITS.maxVideoDurationSeconds) return `Video terlalu panjang (maks ${UPLOAD_LIMITS.maxVideoDurationSeconds} detik).`;
  }
  return null;
}

export function validateCount(existing: number, adding: number): string | null {
  return existing + adding > UPLOAD_LIMITS.maxFiles ? `Maksimal ${UPLOAD_LIMITS.maxFiles} berkas per laporan.` : null;
}

export interface UploadFile {
  file: File;
  /** Gambar dari video hanya pelengkap: bila gagal diunggah, laporan tetap dikirim. */
  optional: boolean;
}

/**
 * Daftar berkas yang diunggah: pilihan warga, lalu satu gambar dari tiap video selama masih ada slot
 * (maks UPLOAD_LIMITS.maxFiles). AI hanya membaca foto, jadi tanpa gambar ini isi video tidak dinilai.
 */
export function filesToUpload(items: { file: File; frame?: Blob | null }[]): UploadFile[] {
  const frames = items.flatMap(({ file, frame }) =>
    frame ? [{ file: new File([frame], `${file.name.replace(/\.[^.]+$/, '')}-gambar.jpg`, { type: 'image/jpeg' }), optional: true }] : [],
  );
  const chosen = items.map(({ file }) => ({ file, optional: false }));
  return [...chosen, ...frames.slice(0, Math.max(0, UPLOAD_LIMITS.maxFiles - chosen.length))];
}

/** Membaca durasi video dan mengambil satu frame (JPEG) untuk pratinjau; frame ini juga calon masukan AI. Hanya di browser. */
export function readVideoMeta(file: Blob): Promise<{ durationSeconds: number; frame: Blob | null }> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const video = document.createElement('video');
    video.preload = 'metadata';
    video.muted = true;
    video.playsInline = true;
    const done = (frame: Blob | null) => {
      const durationSeconds = Number.isFinite(video.duration) ? video.duration : 0;
      URL.revokeObjectURL(url);
      resolve({ durationSeconds, frame });
    };
    video.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Video tidak dapat dibaca.'));
    };
    video.onloadedmetadata = () => {
      video.currentTime = Math.min(0.5, video.duration / 2 || 0);
    };
    video.onseeked = () => {
      const canvas = document.createElement('canvas');
      canvas.width = Math.min(video.videoWidth, 1280) || 640;
      canvas.height = Math.round((canvas.width * video.videoHeight) / (video.videoWidth || 1)) || 360;
      const ctx = canvas.getContext('2d');
      if (!ctx) return done(null);
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
      canvas.toBlob((blob) => done(blob), 'image/jpeg', 0.8);
    };
    video.src = url;
  });
}
