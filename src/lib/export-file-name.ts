/**
 * Satu-satunya pembuat nama file ekspor (aturan tim): `Export-<isi>-<periode>.<ekstensi>`,
 * mis. `Export-JadwalPerbaikan-2026-12-14.xlsx` atau `Export-AkurasiAI-2026-12-12.json`.
 */
export function exportFileName(what: string, period: string, extension: string): string {
  const safeWhat = what.replace(/[^A-Za-z0-9]/g, '');
  const safePeriod = period.replace(/[^0-9A-Za-z-]/g, '-');
  const safeExtension = extension.replace(/^\./, '');
  return `Export-${safeWhat}-${safePeriod}.${safeExtension}`;
}
