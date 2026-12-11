import type { KasusStatus, PriorityLabel } from '@/domain/types';

export type Tone = 'info' | 'progress' | 'done' | 'danger' | 'neutral';

export const STATUS_META: Record<KasusStatus, { label: string; tone: Tone }> = {
  DILAPORKAN: { label: 'Dilaporkan', tone: 'info' },
  MENUNGGU_VERIFIKASI: { label: 'Menunggu verifikasi', tone: 'info' },
  TERVERIFIKASI: { label: 'Terverifikasi', tone: 'info' },
  DITOLAK: { label: 'Ditolak', tone: 'neutral' },
  DALAM_PENILAIAN: { label: 'Dalam penilaian', tone: 'progress' },
  DIJADWALKAN: { label: 'Dijadwalkan', tone: 'progress' },
  DIKERJAKAN: { label: 'Dikerjakan', tone: 'progress' },
  SELESAI: { label: 'Selesai', tone: 'done' },
};

export const PRIORITY_META: Record<PriorityLabel, { label: string; tone: Tone }> = {
  P1: { label: 'P1 Kritis', tone: 'danger' },
  P2: { label: 'P2 Tinggi', tone: 'progress' },
  P3: { label: 'P3 Sedang', tone: 'info' },
  P4: { label: 'P4 Rendah', tone: 'neutral' },
};

export function formatRelativeId(iso: string, now: Date = new Date()): string {
  const diffMs = now.getTime() - new Date(iso).getTime();
  const minutes = Math.floor(diffMs / 60_000);
  if (minutes < 1) return 'baru saja';
  if (minutes < 60) return `${minutes} menit lalu`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} jam lalu`;
  return `${Math.floor(hours / 24)} hari lalu`;
}

/** Tanggal pendek Bahasa Indonesia (zona Jakarta), mis. "4 Des". */
export function formatDateId(iso: string): string {
  return new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'short', timeZone: 'Asia/Jakarta' }).format(new Date(iso));
}

export const ACTOR_LABELS = { warga: 'Warga', petugas: 'Petugas', koordinator: 'Koordinator', system: 'Sistem' } as const;

/** Tanggal dan jam pendek (zona Jakarta), mis. "4 Des, 15.12". */
export function formatDateTimeId(iso: string): string {
  return new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'Asia/Jakarta' }).format(new Date(iso));
}
