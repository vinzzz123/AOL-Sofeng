import type { SupabaseClient } from '@supabase/supabase-js';
import { AI_CONFIG, UPLOAD_LIMITS } from '@/config/constants';
import { LlmCallError, type LlmImage } from './llm-client';

/** Port foto bukti untuk AI. Foto sudah tanpa EXIF (dibersihkan saat unggah) dan tanpa foto tersembunyi. */
export interface EvidenceImageSource {
  imagesFor(storagePaths: readonly string[]): Promise<LlmImage[]>;
}

/**
 * URL bertanda tangan berumur pendek dari bucket media: model mengambil foto langsung dari storage,
 * jadi server tidak membuffer foto di memori. Path yang gagal ditandatangani dilewati.
 */
export class SupabaseEvidenceImageSource implements EvidenceImageSource {
  constructor(
    private readonly adminClient: SupabaseClient,
    private readonly bucket: string = UPLOAD_LIMITS.mediaBucket,
    private readonly ttlSeconds: number = AI_CONFIG.signedImageUrlTtlSeconds,
  ) {}

  async imagesFor(storagePaths: readonly string[]): Promise<LlmImage[]> {
    if (storagePaths.length === 0) return [];
    const { data, error } = await this.adminClient.storage
      .from(this.bucket)
      .createSignedUrls([...storagePaths], this.ttlSeconds);
    if (error || !data) {
      throw new LlmCallError('AI_IMAGE_URLS_FAILED', `Gagal membuat URL foto untuk AI: ${error?.message ?? 'data kosong'}`);
    }
    return data.flatMap((item) => (item.signedUrl && !item.error ? [{ url: item.signedUrl }] : []));
  }
}

/** Tanpa foto: dipakai di uji dan bila storage belum dikonfigurasi. */
export const NO_IMAGES: EvidenceImageSource = {
  async imagesFor() {
    return [];
  },
};
