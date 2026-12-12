-- LaporRW: perbaikan audit prasyarat override status manual dan reset severity saat ditolak ulang
--
-- 1. staff_submit_verification: saat laporan ditolak (p_is_valid = false), reset kasus.severity ke NULL.
-- 2. staff_change_status: tolak override manual ke MENUNGGU_VERIFIKASI/DALAM_PENILAIAN/DIJADWALKAN/DIKERJAKAN
--    bila assignee atau jadwal belum ada (mencegah kasus yatim yang hilang dari daftar tugas petugas).
--
-- Rollback: jalankan ulang definisi staff_submit_verification dan staff_change_status beserta REVOKE/GRANT
--   dari supabase/migrations/20261212000004_staff_workflow_fixes.sql.

SET search_path = public, extensions;

CREATE OR REPLACE FUNCTION public.staff_submit_verification(
  p_kasus_id text,
  p_petugas_id uuid,
  p_is_valid boolean,
  p_severity smallint,
  p_duration numeric,
  p_notes text,
  p_rejected_reason text,
  p_lat double precision,
  p_lng double precision,
  p_distance double precision,
  p_gps_flag boolean,
  p_photo_path text,
  p_photo_mime text,
  p_photo_size integer,
  p_photo_exif_stripped boolean
)
RETURNS void
LANGUAGE plpgsql
SET search_path = public, extensions
AS $$
DECLARE
  v_kasus public.kasus;
  v_to text := CASE WHEN p_is_valid THEN 'TERVERIFIKASI' ELSE 'DITOLAK' END;
BEGIN
  v_kasus := public.staff_lock_kasus(p_kasus_id, 'MENUNGGU_VERIFIKASI');
  IF v_kasus.assigned_verifier_id IS DISTINCT FROM p_petugas_id THEN
    RAISE EXCEPTION 'NOT_ASSIGNED';
  END IF;

  INSERT INTO public.verifikasi (
    kasus_id, petugas_id, arrived_lat, arrived_lng, distance_meters, gps_warning_flag,
    severity, estimated_duration_hours, is_valid, rejected_reason, notes
  ) VALUES (
    p_kasus_id, p_petugas_id, p_lat, p_lng, p_distance, p_gps_flag,
    CASE WHEN p_is_valid THEN p_severity END, CASE WHEN p_is_valid THEN p_duration END, p_is_valid,
    CASE WHEN p_is_valid THEN NULL ELSE btrim(p_rejected_reason) END, NULLIF(btrim(COALESCE(p_notes, '')), '')
  )
  ON CONFLICT (kasus_id) DO UPDATE
    SET petugas_id = EXCLUDED.petugas_id,
        arrived_lat = EXCLUDED.arrived_lat,
        arrived_lng = EXCLUDED.arrived_lng,
        distance_meters = EXCLUDED.distance_meters,
        gps_warning_flag = EXCLUDED.gps_warning_flag,
        severity = EXCLUDED.severity,
        estimated_duration_hours = EXCLUDED.estimated_duration_hours,
        is_valid = EXCLUDED.is_valid,
        rejected_reason = EXCLUDED.rejected_reason,
        notes = EXCLUDED.notes,
        verified_at = now();

  IF p_photo_path IS NOT NULL THEN
    INSERT INTO public.bukti (kasus_id, stage, media_kind, mime_type, storage_path, size_bytes, exif_stripped, uploaded_by)
    VALUES (p_kasus_id, 'verifikasi', 'photo', p_photo_mime, p_photo_path, p_photo_size, p_photo_exif_stripped, p_petugas_id);
  END IF;

  UPDATE public.kasus
  SET status = v_to,
      severity = CASE WHEN p_is_valid THEN p_severity ELSE NULL END,
      rejected_reason = CASE WHEN p_is_valid THEN NULL ELSE btrim(p_rejected_reason) END,
      updated_at = now()
  WHERE id = p_kasus_id;

  INSERT INTO public.status_events (kasus_id, from_status, to_status, actor_id, actor_role, note)
  VALUES (p_kasus_id, 'MENUNGGU_VERIFIKASI', v_to, p_petugas_id, 'petugas',
          CASE WHEN p_is_valid THEN 'Kerusakan dikonfirmasi di lokasi' ELSE btrim(p_rejected_reason) END);
END;
$$;

CREATE OR REPLACE FUNCTION public.staff_change_status(
  p_kasus_id text,
  p_expected_status text,
  p_to_status text,
  p_actor_id uuid,
  p_reason text
)
RETURNS void
LANGUAGE plpgsql
SET search_path = public, extensions
AS $$
DECLARE
  v_kasus public.kasus;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.users WHERE id = p_actor_id AND role = 'koordinator' AND is_active) THEN
    RAISE EXCEPTION 'FORBIDDEN';
  END IF;
  v_kasus := public.staff_lock_kasus(p_kasus_id, p_expected_status);
  IF char_length(btrim(COALESCE(p_reason, ''))) < 3 THEN
    RAISE EXCEPTION 'REASON_REQUIRED';
  END IF;

  IF p_to_status = 'MENUNGGU_VERIFIKASI' AND v_kasus.assigned_verifier_id IS NULL THEN
    RAISE EXCEPTION 'PREREQUISITE_MISSING';
  END IF;
  IF p_to_status = 'DALAM_PENILAIAN' AND v_kasus.assigned_estimator_id IS NULL THEN
    RAISE EXCEPTION 'PREREQUISITE_MISSING';
  END IF;
  IF p_to_status IN ('DIJADWALKAN', 'DIKERJAKAN')
     AND NOT EXISTS (SELECT 1 FROM public.jadwal WHERE kasus_id = p_kasus_id) THEN
    RAISE EXCEPTION 'PREREQUISITE_MISSING';
  END IF;

  IF p_to_status IN ('DILAPORKAN', 'MENUNGGU_VERIFIKASI', 'TERVERIFIKASI') THEN
    DELETE FROM public.jadwal WHERE kasus_id = p_kasus_id;
    DELETE FROM public.penilaian WHERE kasus_id = p_kasus_id;
  ELSIF p_to_status = 'DALAM_PENILAIAN' THEN
    DELETE FROM public.jadwal WHERE kasus_id = p_kasus_id;
  END IF;

  UPDATE public.kasus
  SET status = p_to_status,
      assigned_verifier_id = CASE WHEN p_to_status = 'DILAPORKAN' THEN NULL ELSE assigned_verifier_id END,
      assigned_estimator_id = CASE WHEN p_to_status IN ('DILAPORKAN', 'MENUNGGU_VERIFIKASI', 'TERVERIFIKASI') THEN NULL ELSE assigned_estimator_id END,
      severity = CASE WHEN p_to_status IN ('DILAPORKAN', 'MENUNGGU_VERIFIKASI') THEN NULL ELSE severity END,
      rejected_reason = CASE WHEN p_to_status = 'DITOLAK' THEN btrim(p_reason) ELSE NULL END,
      updated_at = now()
  WHERE id = p_kasus_id;

  INSERT INTO public.status_events (kasus_id, from_status, to_status, actor_id, actor_role, note)
  VALUES (p_kasus_id, p_expected_status, p_to_status, p_actor_id, 'koordinator', btrim(p_reason));
END;
$$;

REVOKE ALL ON FUNCTION public.staff_submit_verification(text, uuid, boolean, smallint, numeric, text, text, double precision, double precision, double precision, boolean, text, text, integer, boolean) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.staff_change_status(text, text, text, uuid, text) FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.staff_submit_verification(text, uuid, boolean, smallint, numeric, text, text, double precision, double precision, double precision, boolean, text, text, integer, boolean) TO service_role;
GRANT EXECUTE ON FUNCTION public.staff_change_status(text, text, text, uuid, text) TO service_role;
