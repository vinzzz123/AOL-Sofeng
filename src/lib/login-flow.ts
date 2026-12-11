/**
 * Menyimpan data langkah 1 (nomor HP) untuk dipakai di halaman kode OTP (/masuk/otp).
 * Disimpan di sessionStorage: hilang saat tab ditutup dan tidak pernah dikirim ke server selain lewat API.
 */
const KEY = 'laporrw.login-flow';

export interface LoginFlow {
  phone: string;
  displayName: string | null;
  consentAccepted: boolean;
  phoneMasked: string;
  /** Waktu (ms epoch) kode boleh dikirim ulang. */
  resendAt: number;
}

export function saveLoginFlow(flow: LoginFlow): void {
  try {
    sessionStorage.setItem(KEY, JSON.stringify(flow));
  } catch {
    /* penyimpanan diblokir: halaman OTP akan mengarahkan kembali ke /masuk */
  }
}

export function loadLoginFlow(): LoginFlow | null {
  try {
    const raw = sessionStorage.getItem(KEY);
    if (!raw) return null;
    const v = JSON.parse(raw) as Partial<LoginFlow>;
    if (typeof v.phone !== 'string' || typeof v.phoneMasked !== 'string' || typeof v.consentAccepted !== 'boolean') return null;
    return { phone: v.phone, displayName: v.displayName ?? null, consentAccepted: v.consentAccepted, phoneMasked: v.phoneMasked, resendAt: Number(v.resendAt) || 0 };
  } catch {
    return null;
  }
}

export function clearLoginFlow(): void {
  try {
    sessionStorage.removeItem(KEY);
  } catch {
    /* abaikan */
  }
}

/** Waktu (ms epoch) kode boleh dikirim ulang, dihitung dari sekarang. */
export const resendAtFrom = (seconds: number): number => Date.now() + seconds * 1000;
