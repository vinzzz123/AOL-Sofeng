import { WORKING_HOURS } from '@/config/constants';

/**
 * Aturan jadwal FR-43, dipakai bersama oleh kalender manual koordinator, pemeriksaan server,
 * dan saran jadwal (FR-64). Dipindah dari src/lib/staff/schedule.ts agar server dan klien memakai satu sumber.
 */

const OFFSET_MS = 7 * 3600 * 1000; // WIB (UTC+7, tanpa waktu musim panas)

export function isValidDateKey(dateKey: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateKey)) return false;
  const [y, m, d] = dateKey.split('-').map(Number);
  const parsed = new Date(Date.UTC(y!, m! - 1, d!));
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === dateKey;
}

export function jakartaParts(d: Date) {
  const j = new Date(d.getTime() + OFFSET_MS);
  return { weekday: j.getUTCDay(), hour: j.getUTCHours() + j.getUTCMinutes() / 60, dateKey: j.toISOString().slice(0, 10) };
}

/** Waktu WIB (tanggal `YYYY-MM-DD` dan jam desimal) menjadi Date UTC. */
export function jakartaDate(dateKey: string, hour: number): Date {
  const [y = 1970, m = 1, d = 1] = dateKey.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d) + hour * 3600 * 1000 - OFFSET_MS);
}

const WIB_DAY_NAMES = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'] as const;

function formatWibTime(d: Date): string {
  const j = new Date(d.getTime() + OFFSET_MS);
  return `${String(j.getUTCHours()).padStart(2, '0')}.${String(j.getUTCMinutes()).padStart(2, '0')}`;
}

/** Label slot untuk manusia, mis. "Senin 15/12 08.00-10.00 WIB". */
export function formatWibSlot(start: Date, end: Date): string {
  const { weekday, dateKey } = jakartaParts(start);
  const [, month = '', day = ''] = dateKey.split('-');
  return `${WIB_DAY_NAMES[weekday]} ${day}/${month} ${formatWibTime(start)}-${formatWibTime(end)} WIB`;
}

export interface Slot {
  kasusId: string;
  workerId: string;
  start: Date;
  end: Date;
}

export type SlotCheck = { ok: true; end: Date } | { ok: false; error: string };

export interface SlotInput {
  start: Date;
  durationHours: number;
  crewSize: 1 | 2;
  workerIds: string[];
  existing: Slot[];
  ignoreKasusId?: string;
}

const pad = (h: number) => `${String(Math.floor(h)).padStart(2, '0')}.00`;

/** Aturan FR-43: dalam jam kerja, tidak bentrok, dan pekerjaan 2 petugas butuh keduanya bebas. */
export function validateSlot(input: SlotInput, nameOf: (workerId: string) => string = (id) => id): SlotCheck {
  const { start, durationHours, crewSize, workerIds, existing, ignoreKasusId } = input;
  if (new Set(workerIds).size !== workerIds.length || workerIds.length !== crewSize) {
    return { ok: false, error: crewSize === 2 ? 'Pekerjaan ini butuh 2 petugas; pilih keduanya' : 'Pekerjaan ini butuh 1 petugas' };
  }
  if (!(durationHours > 0)) return { ok: false, error: 'Durasi pekerjaan belum diketahui' };

  const end = new Date(start.getTime() + durationHours * 3600 * 1000);
  const s = jakartaParts(start);
  const e = jakartaParts(end);
  const { startHour, endHour } = WORKING_HOURS;
  const days: readonly number[] = WORKING_HOURS.workDays;

  if (!days.includes(s.weekday)) return { ok: false, error: 'Hari itu bukan hari kerja' };
  if (durationHours > endHour - startHour) return { ok: false, error: `Durasi ${durationHours} jam melebihi satu hari kerja (${pad(startHour)}-${pad(endHour)}); pekerjaan harus dibagi` };
  if (s.hour < startHour || e.dateKey !== s.dateKey || e.hour > endHour) return { ok: false, error: `Di luar jam kerja (${pad(startHour)}-${pad(endHour)})` };

  for (const slot of existing) {
    if (slot.kasusId === ignoreKasusId || !workerIds.includes(slot.workerId)) continue;
    if (start < slot.end && end > slot.start) return { ok: false, error: `${nameOf(slot.workerId)} sudah ada jadwal ${slot.kasusId} pada jam itu` };
  }
  return { ok: true, end };
}

/**
 * Jam mulai bulat yang membuat pekerjaan selesai dalam jam kerja (FR-43). Kosong bila durasi melebihi satu hari
 * kerja atau belum diketahui; daftar pilihan di layar tidak lagi menawarkan jam yang pasti ditolak (temuan F11).
 */
export function validStartHours(durationHours: number): number[] {
  const { startHour, endHour } = WORKING_HOURS;
  if (!(durationHours > 0)) return [];
  const hours: number[] = [];
  for (let h = startHour; h + durationHours <= endHour; h++) hours.push(h);
  return hours;
}
