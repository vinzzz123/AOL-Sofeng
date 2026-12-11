import { describe, expect, it } from 'vitest';
import { digitsOnly, formatRupiah, formatRupiahDigits } from '@/lib/rupiah';

describe('format rupiah', () => {
  it('memberi titik ribuan mulai dari 1.000', () => {
    expect(formatRupiahDigits('999')).toBe('999');
    expect(formatRupiahDigits('1000')).toBe('1.000');
    expect(formatRupiahDigits('1500000')).toBe('1.500.000');
    expect(formatRupiah(650000)).toBe('Rp 650.000');
    expect(formatRupiah(0)).toBe('Rp 0');
  });
  it('membersihkan huruf, titik, dan nol di depan; membatasi panjang', () => {
    expect(digitsOnly('Rp 1.500.000')).toBe('1500000');
    expect(digitsOnly('007')).toBe('7');
    expect(digitsOnly('0')).toBe('0');
    expect(digitsOnly('1234567890123456')).toHaveLength(12);
  });
  it('input bertahap tetap rapi saat mengetik dan menghapus', () => {
    expect(['1', '12', '123', '1234', '12345'].map(formatRupiahDigits)).toEqual(['1', '12', '123', '1.234', '12.345']);
    expect(formatRupiahDigits(digitsOnly('1.23'))).toBe('123');
  });
});
