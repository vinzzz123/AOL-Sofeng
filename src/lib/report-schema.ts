import { z } from 'zod';
import { DAMAGE_TYPES, SERVICE_AREA_BOUNDS } from '@/config/constants';
import { isInsideServiceArea } from '@/lib/geo';

export const reportSchema = z.object({
  damageType: z.enum(DAMAGE_TYPES, { message: 'Pilih jenis kerusakan' }),
  location: z
    .object({ lat: z.number(), lng: z.number() })
    .nullable()
    .transform((v, ctx) => {
      if (v === null) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'Tentukan lokasi kerusakan di peta atau dengan lokasi Anda' });
        return z.NEVER;
      }
      if (!isInsideServiceArea(v.lat, v.lng)) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, message: `Lokasi di luar wilayah layanan ${SERVICE_AREA_BOUNDS.name}` });
        return z.NEVER;
      }
      return v;
    }),
  description: z.string().trim().min(10, 'Jelaskan kerusakan minimal 10 karakter').max(2000, 'Deskripsi maksimal 2000 karakter'),
  addressHint: z.string().trim().max(200, 'Patokan alamat maksimal 200 karakter').optional(),
});
/** Nilai isian di form (lokasi boleh kosong) dan nilai valid setelah lolos pemeriksaan. */
export type ReportInput = z.input<typeof reportSchema>;
export type ReportValues = z.output<typeof reportSchema>;
