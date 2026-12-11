/** Hanya angka, tanpa nol di depan (kecuali nilai 0). */
export function digitsOnly(value: string): string {
  const digits = value.replace(/\D/g, '').replace(/^0+(?=\d)/, '');
  return digits.slice(0, 12);
}

/** "1500000" -> "1.500.000" (pemisah ribuan titik, gaya Indonesia). */
export function formatRupiahDigits(digits: string): string {
  return digitsOnly(digits).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}

/** Untuk menampilkan angka: 1500000 -> "Rp 1.500.000". */
export function formatRupiah(amount: number): string {
  return `Rp ${formatRupiahDigits(String(Math.max(0, Math.trunc(amount))))}`;
}
