import type { SupabaseClient } from '@supabase/supabase-js';
import { AI_CONFIG, UPLOAD_LIMITS } from '@/config/constants';
import { LlmCallError, type LlmImage } from './llm-client';

/** Port foto bukti untuk AI. Foto sudah tanpa EXIF (dibersihkan saat unggah) dan tanpa foto tersembunyi. */
export interface EvidenceImageSource {
  imagesFor(storagePaths: readonly string[]): Promise<LlmImage[]>;
}

type ImageMime = (typeof UPLOAD_LIMITS.allowedImageMimes)[number];
const IMAGE_FETCH_TIMEOUT_MS = 10_000;

const isImageMime = (value: string): value is ImageMime => (UPLOAD_LIMITS.allowedImageMimes as readonly string[]).includes(value);

/**
 * Foto sebagai base64 bila URL storage bukan HTTPS. API Claude hanya mengambil URL HTTPS ("Only HTTPS URLs are
 * supported."), sedangkan Supabase lokal memberi http://localhost (temuan uji browser F5). Hanya terjadi saat
 * pengembangan; di Supabase hosting URL selalu HTTPS sehingga foto tidak pernah dibuffer server.
 * Foto yang gagal diambil, terlalu besar, atau bukan gambar dilewati.
 */
export async function embedNonHttpsImage(url: string, fetchFn: typeof fetch = fetch): Promise<LlmImage | null> {
  if (url.startsWith('https://')) return { url };
  try {
    const res = await fetchFn(url, { signal: AbortSignal.timeout(IMAGE_FETCH_TIMEOUT_MS) });
    if (!res.ok) return null;
    const mediaType = (res.headers.get('content-type') ?? '').split(';')[0]!.trim();
    const declaredSize = Number(res.headers.get('content-length') ?? '0');
    if (!isImageMime(mediaType) || declaredSize > UPLOAD_LIMITS.maxImageBytes) return null;
    const bytes = Buffer.from(await res.arrayBuffer());
    if (bytes.byteLength === 0 || bytes.byteLength > UPLOAD_LIMITS.maxImageBytes) return null;
    return { base64: bytes.toString('base64'), mediaType };
  } catch {
    return null;
  }
}

/**
 * URL bertanda tangan berumur pendek dari bucket media: model mengambil foto langsung dari storage,
 * jadi server tidak membuffer foto di memori (kecuali URL non-HTTPS saat pengembangan, lihat embedNonHttpsImage).
 * Path yang gagal ditandatangani dilewati.
 */
export class SupabaseEvidenceImageSource implements EvidenceImageSource {
  constructor(
    private readonly adminClient: SupabaseClient,
    private readonly bucket: string = UPLOAD_LIMITS.mediaBucket,
    private readonly ttlSeconds: number = AI_CONFIG.signedImageUrlTtlSeconds,
    private readonly fetchFn: typeof fetch = fetch,
  ) {}

  async imagesFor(storagePaths: readonly string[]): Promise<LlmImage[]> {
    if (storagePaths.length === 0) return [];
    const { data, error } = await this.adminClient.storage
      .from(this.bucket)
      .createSignedUrls([...storagePaths], this.ttlSeconds);
    if (error || !data) {
      throw new LlmCallError('AI_IMAGE_URLS_FAILED', `Gagal membuat URL foto untuk AI: ${error?.message ?? 'data kosong'}`);
    }
    const urls = data.flatMap((item) => (item.signedUrl && !item.error ? [item.signedUrl] : []));
    const images = await Promise.all(urls.map((url) => embedNonHttpsImage(url, this.fetchFn)));
    return images.filter((image): image is LlmImage => image !== null);
  }
}

/** Tanpa foto: dipakai di uji dan bila storage belum dikonfigurasi. */
export const NO_IMAGES: EvidenceImageSource = {
  async imagesFor() {
    return [];
  },
};
