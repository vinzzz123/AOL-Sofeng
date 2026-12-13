-- Hak akses eksplisit bagi service_role pada proyek Supabase Cloud baru (Postgres 17+)
-- Di Cloud dengan setelan Data API ketat, default privilege role postgres tidak otomatis
-- memberi SELECT/INSERT/UPDATE/DELETE atau USAGE sequence kepada service_role.
-- Hak akses anon dan authenticated sengaja tidak ditambah agar permukaan Data API tetap tertutup.

GRANT USAGE ON SCHEMA public TO service_role;

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE
  public.users,
  public.kasus,
  public.laporan,
  public.bukti,
  public.verifikasi,
  public.penilaian,
  public.jadwal,
  public.jadwal_petugas,
  public.status_events,
  public.ai_runs,
  public.ai_corrections,
  public.rate_limit_events
TO service_role;

GRANT SELECT ON TABLE
  public.public_kasus_summary,
  public.public_laporan_summary,
  public.public_bukti_summary,
  public.public_status_events,
  public.public_verifikasi_summary,
  public.public_penilaian_summary,
  public.public_jadwal_summary
TO service_role;

GRANT USAGE, SELECT, UPDATE ON SEQUENCE
  public.kasus_seq,
  public.laporan_seq
TO service_role;

GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA public TO service_role;

ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
  GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO service_role;

ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
  GRANT USAGE, SELECT, UPDATE ON SEQUENCES TO service_role;

ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
  GRANT EXECUTE ON FUNCTIONS TO service_role;
