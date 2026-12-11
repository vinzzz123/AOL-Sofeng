import { postJson, type ApiResult } from '@/lib/api-client';

interface SignResponse {
  stagingPath: string;
  signedUrl: string;
}
interface VerifyResponse {
  verificationToken: string;
}

const failure = (code: string, message: string, status: number): ApiResult<never> => ({ ok: false, error: { code, message, status } });

/**
 * Alur 3 langkah dari kontrak API: minta URL bertanda tangan, kirim berkas ke penyimpanan sementara,
 * lalu minta server memeriksa (magic bytes, ukuran, durasi, hapus EXIF) dan memberi token verifikasi.
 */
export async function uploadEvidence(file: Blob, fetchFn: typeof fetch = fetch, stage: 'laporan' | 'verifikasi' | 'selesai' = 'laporan'): Promise<ApiResult<string>> {
  const sign = await postJson<SignResponse>('/api/uploads/sign', { mimeType: file.type, sizeBytes: file.size, stage }, fetchFn);
  if (!sign.ok) return sign;

  try {
    // Format yang sama dengan uploadToSignedUrl milik supabase-js.
    const form = new FormData();
    form.append('cacheControl', '3600');
    form.append('', file);
    const put = await fetchFn(sign.data.signedUrl, { method: 'PUT', headers: { 'x-upsert': 'false' }, body: form });
    if (!put.ok) return failure('UPLOAD_FAILED', 'Gagal mengunggah berkas. Coba lagi.', put.status);
  } catch {
    return failure('NETWORK', 'Tidak dapat terhubung ke server. Periksa koneksi Anda.', 0);
  }

  const verify = await postJson<VerifyResponse>('/api/uploads/verify', { stagingPath: sign.data.stagingPath, stage, declaredMimeType: file.type }, fetchFn);
  if (!verify.ok) return verify;
  return { ok: true, data: verify.data.verificationToken };
}
