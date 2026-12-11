export interface ApiError {
  code: string;
  message: string;
  status: number;
  retryAfterSeconds?: number;
}

export type ApiResult<T> = { ok: true; data: T } | { ok: false; error: ApiError };

interface ErrorBody {
  error?: { code?: string; message?: string; details?: { retryAfterSeconds?: number } };
}

/** POST JSON ke API LaporRW dan mengembalikan hasil bertipe; tidak pernah melempar. */
export async function postJson<T>(url: string, body: unknown, fetchFn: typeof fetch = fetch): Promise<ApiResult<T>> {
  try {
    const res = await fetchFn(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      credentials: 'same-origin',
    });
    const json: unknown = await res.json().catch(() => null);
    if (res.ok) return { ok: true, data: json as T };

    const err = (json as ErrorBody | null)?.error;
    const header = Number(res.headers.get('Retry-After'));
    const retryAfterSeconds = Number.isFinite(header) && header > 0 ? header : err?.details?.retryAfterSeconds;
    return {
      ok: false,
      error: { code: err?.code ?? 'UNKNOWN', message: err?.message ?? 'Terjadi kesalahan. Coba lagi.', status: res.status, retryAfterSeconds },
    };
  } catch {
    return { ok: false, error: { code: 'NETWORK', message: 'Tidak dapat terhubung ke server. Periksa koneksi Anda.', status: 0 } };
  }
}
