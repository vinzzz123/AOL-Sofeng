/**
 * Pemeriksa angka untuk teks AI (FR-60, FR-63, FR-64): setiap angka yang ditulis AI harus berasal dari
 * fakta yang dihitung kode. Teks yang memuat angka karangan dibuang dan diganti teks dari kode.
 */

// ID kasus/laporan (KS-0012, LP-0045) bukan klaim angka; dibuang sebelum angka diperiksa.
const RECORD_ID_PATTERN = /\b(?:KS|LP)-\d+\b/giu;
// Angka yang tidak menempel pada huruf, sehingga label seperti "P1" tidak dianggap angka.
const STANDALONE_NUMBER_PATTERN = /(?<![\p{L}\d])\d+(?:[.,]\d+)?/gu;
// Untuk fakta: ambil semua deret angka, termasuk bagian tanggal dan jam ("2026-12-15T08:00").
const ANY_NUMBER_PATTERN = /\d+(?:[.,]\d+)?/gu;

function parseLocaleNumber(token: string): number {
  // Titik diikuti tepat 3 digit = pemisah ribuan gaya Indonesia ("1.200"); koma = desimal ("2,5").
  if (/^\d{1,3}(?:\.\d{3})+$/.test(token)) {
    return Number(token.replace(/\./g, ''));
  }
  return Number(token.replace(',', '.'));
}

/** Angka yang diklaim dalam teks AI. */
export function extractClaimedNumbers(text: string): number[] {
  const withoutIds = text.replace(RECORD_ID_PATTERN, ' ');
  return Array.from(withoutIds.matchAll(STANDALONE_NUMBER_PATTERN), (m) => parseLocaleNumber(m[0])).filter(
    Number.isFinite,
  );
}

/** Semua angka yang boleh muncul, dikumpulkan dari fakta (teks maupun angka). */
export function collectAllowedNumbers(...sources: ReadonlyArray<string | number | null | undefined>): number[] {
  const allowed: number[] = [];
  for (const source of sources) {
    if (typeof source === 'number') {
      if (Number.isFinite(source)) allowed.push(source);
    } else if (typeof source === 'string') {
      for (const match of source.matchAll(ANY_NUMBER_PATTERN)) {
        const value = parseLocaleNumber(match[0]);
        if (Number.isFinite(value)) allowed.push(value);
      }
    }
  }
  return allowed;
}

function isSupported(claimed: number, allowed: readonly number[]): boolean {
  return allowed.some(
    (value) =>
      Math.abs(value - claimed) < 1e-6 ||
      Math.round(value) === claimed ||
      Math.round(value * 10) / 10 === claimed,
  );
}

export interface NumberCheckResult {
  ok: boolean;
  unsupported: number[];
}

/** ID kasus/laporan yang disebut teks AI tetapi tidak ada di fakta (ID karangan). */
export function unknownRecordIds(text: string, allowedIds: readonly string[]): string[] {
  const allowed = new Set(allowedIds.map((id) => id.toUpperCase()));
  return Array.from(text.matchAll(RECORD_ID_PATTERN), (m) => m[0].toUpperCase()).filter((id) => !allowed.has(id));
}

/** Lolos bila setiap angka dalam teks sama dengan (atau pembulatan dari) angka di fakta. */
export function checkNumbers(text: string, allowed: readonly number[]): NumberCheckResult {
  const unsupported = extractClaimedNumbers(text).filter((n) => !isSupported(n, allowed));
  return { ok: unsupported.length === 0, unsupported };
}
