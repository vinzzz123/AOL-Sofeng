-- LaporRW: perbaikan alur mundur/verifikasi ulang dan pemeriksaan aktor koordinator di RPC staf
--
-- 1. staff_submit_verification memakai upsert (ON CONFLICT (kasus_id) DO UPDATE) agar kasus yang dibuka
--    kembali (DITOLAK -> DILAPORKAN) atau di-override mundur bisa diverifikasi ulang tanpa bentrok 23505.
-- 2. staff_change_status membersihkan jadwal/penilaian/assignee/severity/rejected_reason saat status mundur.
-- 3. staff_assign, staff_schedule, dan staff_change_status memverifikasi p_actor_id adalah koordinator aktif.
--
-- Rollback: jalankan ulang definisi staff_assign, staff_submit_verification, staff_schedule, dan
--   staff_change_status beserta REVOKE/GRANT dari supabase/migrations/20261212000002_staff_workflow.sql.

SET search_path = public, extensions;

CREATE OR REPLACE FUNCTION public.staff_assign(
  p_kasus_id text,
  p_expected_status text,
  p_kind text,
  p_petugas_id uuid,
  p_actor_id uuid,
  p_note text
)
RETURNS void
LANGUAGE plpgsql
SET search_path = public, extensions
AS $$
DECLARE
  v_to text;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.users WHERE id = p_actor_id AND role = 'koordinator' AND is_active) THEN
    RAISE EXCEPTION 'FORBIDDEN';
  END IF;
  PERFORM public.staff_lock_kasus(p_kasus_id, p_expected_status);
  IF NOT EXISTS (SELECT 1 FROM public.users WHERE id = p_petugas_id AND role = 'petugas' AND is_active) THEN
    RAISE EXCEPTION 'INVALID_WORKER';
  END IF;

  IF p_kind = 'verifikasi' AND p_expected_status = 'DILAPORKAN' THEN
    v_to := 'MENUNGGU_VERIFIKASI';
    UPDATE public.kasus SET status = v_to, assigned_verifier_id = p_petugas_id, updated_at = now() WHERE id = p_kasus_id;
  ELSIF p_kind = 'penilaian' AND p_expected_status = 'TERVERIFIKASI' THEN
    v_to := 'DALAM_PENILAIAN';
    UPDATE public.kasus SET status = v_to, assigned_estimator_id = p_petugas_id, updated_at = now() WHERE id = p_kasus_id;
  ELSE
    RAISE EXCEPTION 'NOT_AWAITING_ASSIGNMENT';
  END IF;

  INSERT INTO public.status_events (kasus_id, from_status, to_status, actor_id, actor_role, note)
  VALUES (p_kasus_id, p_expected_status, v_to, p_actor_id, 'koordinator', NULLIF(btrim(COALESCE(p_note, '')), ''));
END;
$$;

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
      severity = CASE WHEN p_is_valid THEN p_severity ELSE severity END,
      rejected_reason = CASE WHEN p_is_valid THEN NULL ELSE btrim(p_rejected_reason) END,
      updated_at = now()
  WHERE id = p_kasus_id;

  INSERT INTO public.status_events (kasus_id, from_status, to_status, actor_id, actor_role, note)
  VALUES (p_kasus_id, 'MENUNGGU_VERIFIKASI', v_to, p_petugas_id, 'petugas',
          CASE WHEN p_is_valid THEN 'Kerusakan dikonfirmasi di lokasi' ELSE btrim(p_rejected_reason) END);
END;
$$;

CREATE OR REPLACE FUNCTION public.staff_schedule(
  p_kasus_id text,
  p_start timestamptz,
  p_end timestamptz,
  p_actor_id uuid,
  p_worker_ids uuid[]
)
RETURNS void
LANGUAGE plpgsql
SET search_path = public, extensions
AS $$
DECLARE
  v_crew smallint;
  v_jadwal_id uuid;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.users WHERE id = p_actor_id AND role = 'koordinator' AND is_active) THEN
    RAISE EXCEPTION 'FORBIDDEN';
  END IF;
  PERFORM public.staff_lock_kasus(p_kasus_id, 'DALAM_PENILAIAN');
  SELECT crew_size_needed INTO v_crew FROM public.penilaian WHERE kasus_id = p_kasus_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'NOT_ASSESSED';
  END IF;
  IF p_end <= p_start OR cardinality(p_worker_ids) <> v_crew
     OR (SELECT count(DISTINCT w) FROM unnest(p_worker_ids) AS w) <> v_crew THEN
    RAISE EXCEPTION 'INVALID_SCHEDULE';
  END IF;

  PERFORM 1 FROM public.users WHERE id = ANY (p_worker_ids) ORDER BY id FOR UPDATE;
  IF (SELECT count(*) FROM public.users WHERE id = ANY (p_worker_ids) AND role = 'petugas' AND is_active) <> v_crew THEN
    RAISE EXCEPTION 'INVALID_WORKER';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM public.jadwal j
    JOIN public.jadwal_petugas jp ON jp.jadwal_id = j.id
    JOIN public.kasus k ON k.id = j.kasus_id
    WHERE jp.petugas_id = ANY (p_worker_ids)
      AND j.kasus_id <> p_kasus_id
      AND k.status IN ('DIJADWALKAN', 'DIKERJAKAN')
      AND tstzrange(j.scheduled_start, j.scheduled_end) && tstzrange(p_start, p_end)
  ) THEN
    RAISE EXCEPTION 'SCHEDULE_CONFLICT';
  END IF;

  INSERT INTO public.jadwal (kasus_id, scheduled_start, scheduled_end, approved_by)
  VALUES (p_kasus_id, p_start, p_end, p_actor_id)
  ON CONFLICT (kasus_id) DO UPDATE
    SET scheduled_start = EXCLUDED.scheduled_start, scheduled_end = EXCLUDED.scheduled_end,
        approved_by = EXCLUDED.approved_by, updated_at = now()
  RETURNING id INTO v_jadwal_id;
  DELETE FROM public.jadwal_petugas WHERE jadwal_id = v_jadwal_id;
  INSERT INTO public.jadwal_petugas (jadwal_id, petugas_id) SELECT v_jadwal_id, unnest(p_worker_ids);

  UPDATE public.kasus SET status = 'DIJADWALKAN', updated_at = now() WHERE id = p_kasus_id;
  INSERT INTO public.status_events (kasus_id, from_status, to_status, actor_id, actor_role, note)
  VALUES (p_kasus_id, 'DALAM_PENILAIAN', 'DIJADWALKAN', p_actor_id, 'koordinator', 'Perbaikan dijadwalkan');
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
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.users WHERE id = p_actor_id AND role = 'koordinator' AND is_active) THEN
    RAISE EXCEPTION 'FORBIDDEN';
  END IF;
  PERFORM public.staff_lock_kasus(p_kasus_id, p_expected_status);
  IF char_length(btrim(COALESCE(p_reason, ''))) < 3 THEN
    RAISE EXCEPTION 'REASON_REQUIRED';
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

REVOKE ALL ON FUNCTION public.staff_assign(text, text, text, uuid, uuid, text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.staff_submit_verification(text, uuid, boolean, smallint, numeric, text, text, double precision, double precision, double precision, boolean, text, text, integer, boolean) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.staff_schedule(text, timestamptz, timestamptz, uuid, uuid[]) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.staff_change_status(text, text, text, uuid, text) FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.staff_assign(text, text, text, uuid, uuid, text) TO service_role;
GRANT EXECUTE ON FUNCTION public.staff_submit_verification(text, uuid, boolean, smallint, numeric, text, text, double precision, double precision, double precision, boolean, text, text, integer, boolean) TO service_role;
GRANT EXECUTE ON FUNCTION public.staff_schedule(text, timestamptz, timestamptz, uuid, uuid[]) TO service_role;
GRANT EXECUTE ON FUNCTION public.staff_change_status(text, text, text, uuid, text) TO service_role;
