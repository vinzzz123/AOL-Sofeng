import { z } from 'zod';

const PHONE_PATTERN = /^(?:\+62|62|0)8\d{8,12}$/;

/** Menghapus spasi dan tanda hubung supaya nomor seperti "0812-3456 7890" bisa dikirim ke API. */
export const compactPhone = (value: string): string => value.replace(/[\s-]/g, '');

const phone = z
  .string()
  .trim()
  .refine((v) => PHONE_PATTERN.test(compactPhone(v)), 'Masukkan nomor HP Indonesia yang valid, mis. 0812 3456 7890');

export const phoneOnlySchema = z.object({ phone });

/** Langkah 1 (/masuk): nomor HP, nama opsional, persetujuan. */
export const wargaPhoneSchema = z.object({
  phone,
  displayName: z.string().trim().max(80, 'Nama maksimal 80 karakter').optional(),
  consentAccepted: z.boolean().refine((v) => v === true, 'Anda harus menyetujui agar dapat melanjutkan'),
});
export type WargaPhoneValues = z.infer<typeof wargaPhoneSchema>;

/** Langkah 2 (/masuk/otp): kode 6 digit. */
export const otpCodeSchema = z.string().trim().regex(/^\d{6}$/, 'Kode OTP terdiri dari 6 digit');

export const staffLoginSchema = z.object({
  email: z.string().trim().email('Masukkan alamat email yang valid'),
  password: z.string().min(1, 'Kata sandi wajib diisi'),
});
export type StaffLoginValues = z.infer<typeof staffLoginSchema>;
