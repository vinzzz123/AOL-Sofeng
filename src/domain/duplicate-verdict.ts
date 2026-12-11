import { DUPLICATE_CONFIDENCE_SCORES } from '@/config/constants';

/** Jawaban AI saat membandingkan laporan baru dengan kandidat kasus aktif (FR-61). */
export type DuplicateAnswer = 'same' | 'unclear' | 'different';
export type DuplicateConfidence = 'high' | 'medium' | 'low';

/** Keputusan kode: tautkan otomatis, tandai kemungkinan duplikat, atau kasus baru. */
export type DuplicateVerdict = 'merge' | 'possible' | 'new';

export interface DuplicateAiAnswer {
  answer: DuplicateAnswer;
  confidence: DuplicateConfidence;
  matchedKasusId: string | null;
}

export interface DuplicateDecision {
  verdict: DuplicateVerdict;
  kasusId: string | null;
  similarityScore: number;
}

/**
 * Tabel keputusan FR-61. AI hanya mengusulkan; kode yang menautkan.
 *
 * | Jawaban AI                        | Hasil                                             |
 * | --------------------------------- | ------------------------------------------------- |
 * | same, keyakinan high              | merge ke kasus itu                                |
 * | same dengan keyakinan lebih rendah | possible: kasus baru ditandai kemungkinan duplikat |
 * | unclear                           | possible (kandidat terdekat bila AI tidak memilih) |
 * | different                         | new                                               |
 *
 * `candidateIds` harus urut dari yang terdekat. Mengembalikan `null` bila jawaban tidak sah
 * (mis. `same` tanpa ID atau ID di luar kandidat), supaya pemanggil memakai fallback kode.
 */
export function decideDuplicate(
  answer: DuplicateAiAnswer,
  candidateIds: readonly string[],
): DuplicateDecision | null {
  const similarityScore = DUPLICATE_CONFIDENCE_SCORES[answer.confidence];
  const matched = answer.matchedKasusId;
  const matchedIsCandidate = matched !== null && candidateIds.includes(matched);

  if (matched !== null && !matchedIsCandidate) {
    return null;
  }

  switch (answer.answer) {
    case 'different':
      return { verdict: 'new', kasusId: null, similarityScore };
    case 'same':
      if (!matchedIsCandidate) return null;
      return {
        verdict: answer.confidence === 'high' ? 'merge' : 'possible',
        kasusId: matched,
        similarityScore,
      };
    case 'unclear': {
      const target = matchedIsCandidate ? matched : (candidateIds[0] ?? null);
      if (target === null) return { verdict: 'new', kasusId: null, similarityScore };
      return { verdict: 'possible', kasusId: target, similarityScore };
    }
  }
}
