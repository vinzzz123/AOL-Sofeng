import { describe, expect, it } from 'vitest';
import {
  ACTIVE_STATUSES,
  KASUS_STATUSES,
  TERMINAL_STATUSES,
  canOverrideStatus,
  canTransition,
  isActiveStatus,
} from '@/domain/status';

describe('Domain Status Rules', () => {
  it('mendefinisikan tepat 8 status dengan 6 aktif dan 2 terminal', () => {
    expect(KASUS_STATUSES).toHaveLength(8);
    expect(ACTIVE_STATUSES).toHaveLength(6);
    expect(TERMINAL_STATUSES).toEqual(['DITOLAK', 'SELESAI']);
    expect(isActiveStatus('DILAPORKAN')).toBe(true);
    expect(isActiveStatus('DIKERJAKAN')).toBe(true);
    expect(isActiveStatus('SELESAI')).toBe(false);
    expect(isActiveStatus('DITOLAK')).toBe(false);
  });

  it('mengizinkan alur normal sesuai peran yang berwenang', () => {
    expect(canTransition('DILAPORKAN', 'MENUNGGU_VERIFIKASI', 'koordinator').allowed).toBe(true);
    expect(canTransition('MENUNGGU_VERIFIKASI', 'TERVERIFIKASI', 'petugas').allowed).toBe(true);
    expect(canTransition('TERVERIFIKASI', 'DALAM_PENILAIAN', 'koordinator').allowed).toBe(true);
    expect(canTransition('DALAM_PENILAIAN', 'DIJADWALKAN', 'koordinator').allowed).toBe(true);
    expect(canTransition('DIJADWALKAN', 'DIKERJAKAN', 'petugas').allowed).toBe(true);
    expect(canTransition('DIKERJAKAN', 'SELESAI', 'petugas').allowed).toBe(true);
  });

  it('wajib menyertakan alasan saat menolak atau membuka kembali kasus', () => {
    expect(canTransition('MENUNGGU_VERIFIKASI', 'DITOLAK', 'petugas', '').allowed).toBe(false);
    expect(canTransition('MENUNGGU_VERIFIKASI', 'DITOLAK', 'petugas', '   ').allowed).toBe(false);
    expect(
      canTransition('MENUNGGU_VERIFIKASI', 'DITOLAK', 'petugas', 'Lokasi tidak ditemukan').allowed,
    ).toBe(true);
    expect(
      canTransition('TERVERIFIKASI', 'DITOLAK', 'koordinator', 'Bukan aset fasilitas RW').allowed,
    ).toBe(true);
    expect(canTransition('DITOLAK', 'DILAPORKAN', 'koordinator', 'Warga kirim foto jelas').allowed).toBe(
      true,
    );
  });

  it('melarang peran public, warga, dan transisi lintas peran yang tidak sah', () => {
    for (const from of KASUS_STATUSES) {
      for (const to of KASUS_STATUSES) {
        expect(canTransition(from, to, 'public', 'test').allowed).toBe(false);
        expect(canTransition(from, to, 'warga', 'test').allowed).toBe(false);
      }
    }

    expect(canTransition('DILAPORKAN', 'MENUNGGU_VERIFIKASI', 'petugas').allowed).toBe(false);
    expect(canTransition('TERVERIFIKASI', 'DALAM_PENILAIAN', 'petugas').allowed).toBe(false);
    expect(canTransition('DIJADWALKAN', 'SELESAI', 'petugas').allowed).toBe(false);
    expect(canTransition('DIKERJAKAN', 'SELESAI', 'koordinator').allowed).toBe(false);
    expect(canTransition('DILAPORKAN', 'SELESAI', 'koordinator').allowed).toBe(false);
  });

  it('mengizinkan override manual hanya untuk koordinator dengan alasan wajib (FR-44)', () => {
    expect(canOverrideStatus('DIJADWALKAN', 'DILAPORKAN', 'petugas', 'ubah').allowed).toBe(false);
    expect(canOverrideStatus('DIJADWALKAN', 'DIJADWALKAN', 'koordinator', 'sama').allowed).toBe(false);
    expect(canOverrideStatus('DIJADWALKAN', 'DILAPORKAN', 'koordinator', '').allowed).toBe(false);
    expect(
      canOverrideStatus('DIJADWALKAN', 'DILAPORKAN', 'koordinator', 'Jadwal diulang karena hujan').allowed,
    ).toBe(true);
  });
});
