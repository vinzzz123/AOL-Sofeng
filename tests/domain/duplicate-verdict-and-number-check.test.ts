import { describe, expect, it } from 'vitest';
import { decideDuplicate } from '@/domain/duplicate-verdict';
import { checkNumbers, collectAllowedNumbers, extractClaimedNumbers, unknownRecordIds } from '@/domain/number-check';

const CANDIDATES = ['KS-0003', 'KS-0007'] as const; // urut dari terdekat

describe('Tabel keputusan duplikat FR-61', () => {
  it('same + high: tautkan otomatis ke kasus itu', () => {
    expect(decideDuplicate({ answer: 'same', confidence: 'high', matchedKasusId: 'KS-0007' }, CANDIDATES)).toEqual({
      verdict: 'merge',
      kasusId: 'KS-0007',
      similarityScore: 0.9,
    });
  });

  it.each(['medium', 'low'] as const)('same + %s: hanya ditandai kemungkinan duplikat', (confidence) => {
    const decision = decideDuplicate({ answer: 'same', confidence, matchedKasusId: 'KS-0003' }, CANDIDATES);
    expect(decision?.verdict).toBe('possible');
    expect(decision?.kasusId).toBe('KS-0003');
  });

  it('unclear: kemungkinan duplikat dari kandidat yang disebut AI, atau kandidat terdekat', () => {
    expect(decideDuplicate({ answer: 'unclear', confidence: 'low', matchedKasusId: 'KS-0007' }, CANDIDATES)?.kasusId).toBe('KS-0007');
    expect(decideDuplicate({ answer: 'unclear', confidence: 'low', matchedKasusId: null }, CANDIDATES)).toMatchObject({
      verdict: 'possible',
      kasusId: 'KS-0003',
    });
  });

  it('different: kasus baru tanpa tautan', () => {
    expect(decideDuplicate({ answer: 'different', confidence: 'high', matchedKasusId: null }, CANDIDATES)).toMatchObject({
      verdict: 'new',
      kasusId: null,
    });
  });

  it('jawaban tidak sah (ID di luar kandidat atau same tanpa ID) dikembalikan null agar memakai fallback', () => {
    expect(decideDuplicate({ answer: 'same', confidence: 'high', matchedKasusId: 'KS-9999' }, CANDIDATES)).toBeNull();
    expect(decideDuplicate({ answer: 'same', confidence: 'high', matchedKasusId: null }, CANDIDATES)).toBeNull();
    expect(decideDuplicate({ answer: 'different', confidence: 'high', matchedKasusId: 'KS-9999' }, CANDIDATES)).toBeNull();
  });
});

describe('Pemeriksa angka teks AI', () => {
  it('mengambil angka gaya Indonesia dan mengabaikan label P1 serta ID KS-/LP-', () => {
    expect(extractClaimedNumbers('Prioritas P1 untuk KS-0012: 3 pelapor, lubang 2,5 m, biaya 1.200 ribu')).toEqual([3, 2.5, 1200]);
  });

  it('lolos bila semua angka berasal dari fakta, termasuk pembulatan', () => {
    const allowed = collectAllowedNumbers(3, 6.4, 'lubang 30 cm');
    expect(checkNumbers('3 warga melapor, menunggu 6 hari, lubang 30 cm', allowed).ok).toBe(true);
    expect(checkNumbers('menunggu 6,4 hari', allowed).ok).toBe(true);
  });

  it('gagal bila AI mengarang angka', () => {
    const result = checkNumbers('12 warga melapor dan 2 anak terluka', collectAllowedNumbers(3, 0));
    expect(result.ok).toBe(false);
    expect(result.unsupported).toEqual([12, 2]);
  });

  it('fakta jadwal: jam dan tanggal di label slot menjadi angka yang boleh dipakai', () => {
    const allowed = collectAllowedNumbers('1. KS-0004 | P1 skor 82 | 2 jam | Senin 15/12 08.00-10.00 WIB');
    expect(checkNumbers('KS-0004 dikerjakan Senin 15/12 pukul 08.00 selama 2 jam karena skornya 82', allowed).ok).toBe(true);
    expect(checkNumbers('dikerjakan pukul 13.00', allowed).ok).toBe(false);
  });

  it('mendeteksi ID kasus karangan', () => {
    expect(unknownRecordIds('KS-0004 lalu KS-0999', ['KS-0004'])).toEqual(['KS-0999']);
    expect(unknownRecordIds('ks-0004 dulu', ['KS-0004'])).toEqual([]);
  });
});
