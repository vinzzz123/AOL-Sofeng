import { validateSlot as validateDomainSlot, type SlotInput, type SlotCheck } from '@/domain/schedule';

// Aturan murninya sekarang di src/domain/schedule.ts (dipakai bersama server dan saran jadwal FR-64).
// File ini tetap ada agar import layar staf tidak berubah; nama petugas di pesan galat memakai data contoh.
export { isValidDateKey, jakartaDate, jakartaParts, type Slot, type SlotCheck } from '@/domain/schedule';

export const WORKERS = [
  { id: 'dev-petugas-1', name: 'Petugas 1' },
  { id: 'dev-petugas-2', name: 'Petugas 2' },
] as const;
export const workerName = (id: string) => WORKERS.find((w) => w.id === id)?.name ?? id;

/** Aturan FR-43, dengan nama petugas contoh di pesan bentrok. */
export function validateSlot(input: SlotInput): SlotCheck {
  return validateDomainSlot(input, workerName);
}
