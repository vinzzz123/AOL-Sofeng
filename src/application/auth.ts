import type { SupabaseClient } from '@supabase/supabase-js';
import { RATE_LIMITS } from '@/config/constants';
import type { StaffRole, User, UserRole } from '@/domain/types';
import type { KasusRepository, RateLimitRepository } from '@/infrastructure/repositories/contracts';
import { PhoneInUseError } from '@/infrastructure/repositories/contracts';
import { checkOtpLimit } from '@/infrastructure/repositories/rate-limiter';
import { AppError } from './errors';

export function normalizePhoneNumber(rawPhone: string): string {
  const cleaned = rawPhone.replace(/[\s\-().]/g, '');
  let normalized = cleaned;

  if (cleaned.startsWith('08')) {
    normalized = `+62${cleaned.slice(1)}`;
  } else if (cleaned.startsWith('62')) {
    normalized = `+${cleaned}`;
  }

  if (!/^\+[1-9]\d{7,14}$/.test(normalized)) {
    throw new AppError(
      'INVALID_PHONE',
      400,
      'Format nomor HP tidak valid; gunakan format +628... atau 08...',
    );
  }

  return normalized;
}

export function maskPhoneNumber(phone: string): string {
  if (phone.length <= 6) return '***';
  return `${phone.slice(0, 4)}****${phone.slice(-3)}`;
}

export async function requireAuthenticatedUser(
  supabaseClient: SupabaseClient,
  repo: KasusRepository,
): Promise<User> {
  const { data, error } = await supabaseClient.auth.getUser();
  if (error || !data.user) {
    throw new AppError('UNAUTHORIZED', 401, 'Sesi login tidak ditemukan atau sudah berakhir');
  }

  const profile = await repo.getUserById(data.user.id);
  if (!profile || !profile.isActive) {
    throw new AppError('ACCOUNT_INACTIVE', 403, 'Akun tidak aktif atau belum terdaftar');
  }

  return profile;
}

export function requireRole(user: User, allowedRoles: readonly UserRole[]): void {
  if (!allowedRoles.includes(user.role)) {
    throw new AppError(
      'FORBIDDEN',
      403,
      `Peran ${user.role} tidak memiliki akses ke tindakan ini`,
    );
  }
}

export async function requestOtpUseCase(params: {
  phone: string;
  rateLimiter: RateLimitRepository;
  sendOtp: (normalizedPhone: string) => Promise<void>;
}): Promise<{ ok: true; phoneMasked: string; retryAfterSeconds: number }> {
  const normalizedPhone = normalizePhoneNumber(params.phone);
  const limit = await checkOtpLimit(params.rateLimiter, normalizedPhone);

  if (!limit.allowed) {
    throw new AppError(
      'OTP_RATE_LIMITED',
      429,
      `Terlalu banyak permintaan OTP; coba lagi dalam ${limit.retryAfterSeconds} detik`,
      { retryAfterSeconds: limit.retryAfterSeconds },
    );
  }

  await params.sendOtp(normalizedPhone);
  await params.rateLimiter.recordEvent('otp_request', normalizedPhone);
  return {
    ok: true,
    phoneMasked: maskPhoneNumber(normalizedPhone),
    retryAfterSeconds: RATE_LIMITS.otpCooldownSeconds,
  };
}

export async function verifyOtpUseCase(params: {
  phone: string;
  token: string;
  displayName?: string | null;
  consentAccepted?: boolean;
  verifyOtp: (
    normalizedPhone: string,
    token: string,
  ) => Promise<{ userId: string }>;
  signOut?: () => Promise<void>;
  repo: KasusRepository;
}): Promise<{ user: Pick<User, 'id' | 'role' | 'displayName' | 'consentAcceptedAt'> }> {
  const normalizedPhone = normalizePhoneNumber(params.phone);
  const cleanToken = params.token.trim();
  if (!/^\d{4,8}$/.test(cleanToken)) {
    throw new AppError('INVALID_OTP', 400, 'Kode OTP harus berupa 4 sampai 8 digit angka');
  }

  const { userId } = await params.verifyOtp(normalizedPhone, cleanToken);
  const existing = await params.repo.getUserById(userId);

  if (existing && existing.role !== 'warga') {
    await params.signOut?.().catch(() => {});
    throw new AppError(
      'STAFF_USE_EMAIL_LOGIN',
      403,
      'Akun petugas dan koordinator harus masuk menggunakan email dan password',
    );
  }

  if (existing && !existing.isActive) {
    await params.signOut?.().catch(() => {});
    throw new AppError(
      'ACCOUNT_INACTIVE',
      403,
      'Akun warga Anda dinonaktifkan; silakan hubungi pengurus RW',
    );
  }

  if (!existing?.consentAcceptedAt && !params.consentAccepted) {
    await params.signOut?.().catch(() => {});
    throw new AppError(
      'CONSENT_REQUIRED',
      400,
      'Persetujuan penggunaan nomor HP dan pemrosesan AI wajib disetujui saat login pertama',
    );
  }

  let profile: User;
  try {
    profile = await params.repo.upsertWargaProfile({
      id: userId,
      phone: normalizedPhone,
      displayName: params.displayName ?? null,
      consentAcceptedAt: existing?.consentAcceptedAt ?? new Date().toISOString(),
    });
  } catch (err) {
    if (err instanceof PhoneInUseError) {
      // Nomor ini milik akun lain (mis. data impor dengan format nomor berbeda): jangan biarkan sesi setengah jadi.
      await params.signOut?.().catch(() => {});
      throw new AppError('PHONE_IN_USE', 409, 'Nomor HP ini sudah terhubung ke akun lain. Hubungi koordinator RW.');
    }
    throw err;
  }

  return {
    user: {
      id: profile.id,
      role: profile.role,
      displayName: profile.displayName,
      consentAcceptedAt: profile.consentAcceptedAt,
    },
  };
}

export async function staffLoginUseCase(params: {
  email: string;
  password: string;
  signInWithPassword: (email: string, password: string) => Promise<{ userId: string }>;
  signOut: () => Promise<void>;
  repo: KasusRepository;
}): Promise<{ user: Pick<User, 'id' | 'email' | 'displayName' | 'role'> }> {
  const cleanEmail = params.email.trim().toLowerCase();
  const { userId } = await params.signInWithPassword(cleanEmail, params.password);
  const profile = await params.repo.getUserById(userId);

  if (!profile || !profile.isActive || (profile.role !== 'petugas' && profile.role !== 'koordinator')) {
    await params.signOut();
    throw new AppError(
      'FORBIDDEN_STAFF_LOGIN',
      403,
      'Akun tidak terdaftar sebagai Petugas atau Koordinator aktif',
    );
  }

  return {
    user: {
      id: profile.id,
      email: profile.email,
      displayName: profile.displayName,
      role: profile.role,
    },
  };
}

export async function createStaffUserUseCase(params: {
  actor: User;
  email: string;
  password: string;
  displayName: string;
  role: StaffRole;
  phone?: string | null;
  createAuthUser: (input: {
    email: string;
    password: string;
    displayName: string;
    role: StaffRole;
  }) => Promise<{ userId: string }>;
  deleteAuthUser: (userId: string) => Promise<void>;
  repo: KasusRepository;
}): Promise<{ user: Pick<User, 'id' | 'email' | 'displayName' | 'role' | 'isActive'> }> {
  requireRole(params.actor, ['koordinator']);

  const cleanEmail = params.email.trim().toLowerCase();
  const cleanName = params.displayName.trim();
  if (cleanName.length < 2) {
    throw new AppError('INVALID_NAME', 400, 'Nama petugas/koordinator minimal 2 karakter');
  }
  if (params.password.length < 8) {
    throw new AppError('WEAK_PASSWORD', 400, 'Password minimal 8 karakter');
  }

  const normalizedPhone = params.phone ? normalizePhoneNumber(params.phone) : null;
  const { userId } = await params.createAuthUser({
    email: cleanEmail,
    password: params.password,
    displayName: cleanName,
    role: params.role,
  });

  try {
    const profile = await params.repo.createStaffProfile({
      id: userId,
      email: cleanEmail,
      phone: normalizedPhone,
      displayName: cleanName,
      role: params.role,
    });

    return {
      user: {
        id: profile.id,
        email: profile.email,
        displayName: profile.displayName,
        role: profile.role,
        isActive: profile.isActive,
      },
    };
  } catch (err) {
    await params.deleteAuthUser(userId).catch(() => {});
    if (err instanceof PhoneInUseError) {
      throw new AppError('PHONE_IN_USE', 409, 'Nomor HP ini sudah terhubung ke akun lain.');
    }
    throw err;
  }
}
