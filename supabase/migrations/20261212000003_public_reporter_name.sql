-- LaporRW: nama pelapor tidak lagi tampil di halaman publik (keputusan tim 2026-12-12, temuan uji browser F13)
--
-- Publik hanya melihat "Warga" untuk setiap laporan; nama tetap terlihat oleh koordinator dan pelapor sendiri.
-- Kolom, urutan, dan hak akses view tetap sama, jadi API publik tidak berubah bentuk.
--
-- Rollback: jalankan ulang definisi public_laporan_summary dari 20261211000002_functions_and_rls.sql
--   (reporter_name = COALESCE(NULLIF(btrim(u.display_name), ''), 'Warga') dengan JOIN public.users).

SET search_path = public, extensions;

CREATE OR REPLACE VIEW public.public_laporan_summary AS
SELECT
  l.id,
  l.kasus_id,
  l.damage_type,
  l.description,
  'Warga'::text AS reporter_name,
  l.created_at
FROM public.laporan l
JOIN public.users u ON u.id = l.reporter_id;
