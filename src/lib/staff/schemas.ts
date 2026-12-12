import { z } from 'zod';

// Isian kosong ("" dari radio atau input) berarti belum diisi, bukan angka 0; jadi pesan "wajib" yang tampil,
// bukan pesan bawaan Zod berbahasa Inggris (temuan uji browser F8).
const blankToUndefined = (v: unknown) => (v === null || (typeof v === 'string' && v.trim() === '') ? undefined : v);

const hours = z.coerce.number({ message: 'Isi dengan angka' }).positive('Harus lebih dari 0').max(240, 'Maksimal 240 jam');
const rupiah = z.coerce.number({ message: 'Isi dengan angka' }).int('Isi bilangan bulat').min(0, 'Tidak boleh negatif').max(10_000_000_000, 'Nilai terlalu besar');

export const verificationSchema = z
  .object({
    decision: z.enum(['valid', 'tolak']),
    severity: z.preprocess(blankToUndefined, z.coerce.number({ message: 'Pilih tingkat keparahan' }).int('Pilih tingkat keparahan').min(1, 'Pilih tingkat keparahan').max(4, 'Pilih tingkat keparahan').optional()),
    estimatedDurationHours: z.preprocess(blankToUndefined, hours.optional()),
    notes: z.string().trim().max(500, 'Catatan maksimal 500 karakter').optional(),
    rejectedReason: z.string().trim().max(500, 'Alasan maksimal 500 karakter').optional(),
  })
  .superRefine((v, ctx) => {
    if (v.decision === 'valid') {
      if (!v.severity) ctx.addIssue({ code: 'custom', path: ['severity'], message: 'Pilih tingkat keparahan' });
      if (!v.estimatedDurationHours) ctx.addIssue({ code: 'custom', path: ['estimatedDurationHours'], message: 'Isi perkiraan durasi' });
    } else if (!v.rejectedReason) {
      ctx.addIssue({ code: 'custom', path: ['rejectedReason'], message: 'Alasan penolakan wajib diisi' });
    }
  });

export const assessmentSchema = z.object({
  estimatedDurationHours: z.preprocess(blankToUndefined, hours),
  estimatedCostRp: z.preprocess(blankToUndefined, rupiah),
  materialsNeeded: z.string().trim().min(3, 'Isi bahan dan alat').max(500, 'Maksimal 500 karakter'),
  crewSizeNeeded: z.coerce.number({ message: 'Isi dengan angka' }).int('Isi 1 atau 2').min(1, 'Isi 1 atau 2').max(2, 'Hanya tersedia 2 petugas'),
  notes: z.string().trim().max(500, 'Catatan maksimal 500 karakter').optional(),
});

export const finishSchema = z.object({
  note: z.string().trim().min(3, 'Catatan singkat wajib diisi').max(500, 'Maksimal 500 karakter'),
  actualDurationHours: z.preprocess(blankToUndefined, hours.optional()),
  actualCostRp: z.preprocess(blankToUndefined, rupiah.optional()),
});

export type VerificationFormInput = z.input<typeof verificationSchema>;
export type VerificationFormValues = z.output<typeof verificationSchema>;
export type AssessmentFormInput = z.input<typeof assessmentSchema>;
export type AssessmentFormValues = z.output<typeof assessmentSchema>;
export type FinishFormInput = z.input<typeof finishSchema>;
export type FinishFormValues = z.output<typeof finishSchema>;

// Verifikasi dan penilaian ditugaskan ke satu petugas (kasus.assigned_verifier_id / assigned_estimator_id);
// tim 1-2 petugas hanya untuk perbaikan, dipilih saat menjadwalkan.
export const assignmentSchema = z.object({
  workerId: z.string({ message: 'Pilih petugasnya' }).trim().min(1, 'Pilih petugasnya'),
  note: z.string().trim().max(300, 'Catatan maksimal 300 karakter').optional(),
});
export type AssignmentFormInput = z.input<typeof assignmentSchema>;
export type AssignmentFormValues = z.output<typeof assignmentSchema>;

const PRIORITIES = ['P1', 'P2', 'P3', 'P4'] as const;
const STATUS_VALUES = ['DILAPORKAN', 'MENUNGGU_VERIFIKASI', 'TERVERIFIKASI', 'DITOLAK', 'DALAM_PENILAIAN', 'DIJADWALKAN', 'DIKERJAKAN', 'SELESAI'] as const;

export const correctionSchema = z
  .object({
    priority: z.enum(PRIORITIES).optional().or(z.literal('').transform(() => undefined)),
    status: z.enum(STATUS_VALUES).optional().or(z.literal('').transform(() => undefined)),
    reason: z.string().trim().min(3, 'Alasan wajib diisi (minimal 3 karakter)').max(500, 'Alasan maksimal 500 karakter'),
  })
  .refine((v) => v.priority || v.status, { path: ['priority'], message: 'Pilih prioritas atau status yang akan diubah' });
export type CorrectionFormInput = z.input<typeof correctionSchema>;
export type CorrectionFormValues = z.output<typeof correctionSchema>;
