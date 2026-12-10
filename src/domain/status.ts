import type { KasusStatus, Role } from './types';

export const KASUS_STATUSES: readonly KasusStatus[] = [
  'DILAPORKAN',
  'MENUNGGU_VERIFIKASI',
  'TERVERIFIKASI',
  'DITOLAK',
  'DALAM_PENILAIAN',
  'DIJADWALKAN',
  'DIKERJAKAN',
  'SELESAI',
] as const;

export const TERMINAL_STATUSES: readonly KasusStatus[] = ['DITOLAK', 'SELESAI'] as const;

export const ACTIVE_STATUSES: readonly KasusStatus[] = [
  'DILAPORKAN',
  'MENUNGGU_VERIFIKASI',
  'TERVERIFIKASI',
  'DALAM_PENILAIAN',
  'DIJADWALKAN',
  'DIKERJAKAN',
] as const;

export interface StatusTransitionRule {
  from: KasusStatus;
  to: KasusStatus;
  allowedRoles: readonly Exclude<Role, 'public' | 'warga'>[];
  requiresReason: boolean;
  description: string;
}

export const STATUS_TRANSITIONS: readonly StatusTransitionRule[] = [
  {
    from: 'DILAPORKAN',
    to: 'MENUNGGU_VERIFIKASI',
    allowedRoles: ['koordinator'],
    requiresReason: false,
    description: 'Koordinator menugaskan petugas untuk verifikasi lapangan',
  },
  {
    from: 'DILAPORKAN',
    to: 'DITOLAK',
    allowedRoles: ['koordinator'],
    requiresReason: true,
    description: 'Koordinator menolak laporan awal yang tidak valid',
  },
  {
    from: 'MENUNGGU_VERIFIKASI',
    to: 'TERVERIFIKASI',
    allowedRoles: ['petugas'],
    requiresReason: false,
    description: 'Petugas mengonfirmasi kerusakan di lokasi',
  },
  {
    from: 'MENUNGGU_VERIFIKASI',
    to: 'DITOLAK',
    allowedRoles: ['petugas', 'koordinator'],
    requiresReason: true,
    description: 'Petugas atau koordinator menolak laporan karena tidak valid',
  },
  {
    from: 'TERVERIFIKASI',
    to: 'DALAM_PENILAIAN',
    allowedRoles: ['koordinator'],
    requiresReason: false,
    description: 'Koordinator menugaskan petugas menyusun estimasi penilaian',
  },
  {
    from: 'TERVERIFIKASI',
    to: 'DITOLAK',
    allowedRoles: ['koordinator'],
    requiresReason: true,
    description: 'Koordinator menolak kasus terverifikasi jika tidak perlu ditindaklanjuti',
  },
  {
    from: 'DALAM_PENILAIAN',
    to: 'DIJADWALKAN',
    allowedRoles: ['koordinator'],
    requiresReason: false,
    description: 'Koordinator menetapkan jadwal perbaikan dan petugas pelaksana',
  },
  {
    from: 'DALAM_PENILAIAN',
    to: 'DITOLAK',
    allowedRoles: ['koordinator'],
    requiresReason: true,
    description: 'Koordinator menolak kasus setelah penilaian',
  },
  {
    from: 'DIJADWALKAN',
    to: 'DIKERJAKAN',
    allowedRoles: ['petugas'],
    requiresReason: false,
    description: 'Petugas menekan Mulai pada hari pengerjaan',
  },
  {
    from: 'DIJADWALKAN',
    to: 'DITOLAK',
    allowedRoles: ['koordinator'],
    requiresReason: true,
    description: 'Koordinator membatalkan kasus yang sudah dijadwalkan',
  },
  {
    from: 'DIKERJAKAN',
    to: 'SELESAI',
    allowedRoles: ['petugas'],
    requiresReason: false,
    description: 'Petugas menyelesaikan perbaikan dengan foto sesudah dan catatan',
  },
  {
    from: 'DITOLAK',
    to: 'DILAPORKAN',
    allowedRoles: ['koordinator'],
    requiresReason: true,
    description: 'Koordinator membuka kembali kasus yang sebelumnya ditolak',
  },
] as const;

export interface TransitionCheckResult {
  allowed: boolean;
  requiresReason: boolean;
  error?: string;
}

export function isActiveStatus(status: KasusStatus): boolean {
  return !TERMINAL_STATUSES.includes(status);
}

export function canTransition(
  from: KasusStatus,
  to: KasusStatus,
  role: Role,
  reason?: string | null,
): TransitionCheckResult {
  if (role === 'public' || role === 'warga') {
    return {
      allowed: false,
      requiresReason: false,
      error: `Peran ${role} tidak diizinkan mengubah status kasus`,
    };
  }

  const rule = STATUS_TRANSITIONS.find((item) => item.from === from && item.to === to);
  if (!rule) {
    return {
      allowed: false,
      requiresReason: false,
      error: `Transisi status dari ${from} ke ${to} tidak valid`,
    };
  }

  if (!rule.allowedRoles.includes(role)) {
    return {
      allowed: false,
      requiresReason: rule.requiresReason,
      error: `Peran ${role} tidak boleh memindahkan status dari ${from} ke ${to}`,
    };
  }

  if (rule.requiresReason && (!reason || reason.trim().length === 0)) {
    return {
      allowed: false,
      requiresReason: true,
      error: `Alasan wajib diisi untuk transisi dari ${from} ke ${to}`,
    };
  }

  return {
    allowed: true,
    requiresReason: rule.requiresReason,
  };
}

export function canOverrideStatus(
  from: KasusStatus,
  to: KasusStatus,
  role: Role,
  reason?: string | null,
): TransitionCheckResult {
  if (role !== 'koordinator') {
    return {
      allowed: false,
      requiresReason: true,
      error: 'Hanya koordinator yang dapat melakukan override status manual',
    };
  }

  if (from === to) {
    return {
      allowed: false,
      requiresReason: true,
      error: 'Status tujuan harus berbeda dari status saat ini',
    };
  }

  if (!reason || reason.trim().length === 0) {
    return {
      allowed: false,
      requiresReason: true,
      error: 'Alasan wajib diisi saat mengubah status secara manual',
    };
  }

  return {
    allowed: true,
    requiresReason: true,
  };
}
