import type { KasusStatus, PublicStatusEvent } from '@/domain/types';

export const PROGRESS_PATH: KasusStatus[] = ['DILAPORKAN', 'MENUNGGU_VERIFIKASI', 'TERVERIFIKASI', 'DALAM_PENILAIAN', 'DIJADWALKAN', 'DIKERJAKAN', 'SELESAI'];

export interface TimelineStep {
  status: KasusStatus;
  done: boolean;
  event: PublicStatusEvent | null;
}

/** Langkah yang sudah terjadi (dari data) ditambah langkah berikutnya yang belum terjadi; kasus ditolak berhenti di sana. */
export function buildTimeline(events: PublicStatusEvent[], current: KasusStatus): TimelineStep[] {
  const done: TimelineStep[] = [...events].sort((a, b) => a.createdAt.localeCompare(b.createdAt)).map((event) => ({ status: event.toStatus, done: true, event }));
  if (current === 'DITOLAK' || current === 'SELESAI') return done;
  const reached = new Set(done.map((s) => s.status));
  const idx = PROGRESS_PATH.indexOf(current);
  const upcoming = PROGRESS_PATH.slice(idx + 1).filter((s) => !reached.has(s));
  return [...done, ...upcoming.map((status) => ({ status, done: false, event: null }))];
}
