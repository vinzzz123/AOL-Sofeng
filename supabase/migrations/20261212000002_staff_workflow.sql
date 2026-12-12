-- LaporRW: alur kerja staf di database nyata (penugasan, verifikasi, penilaian, jadwal, mulai, selesai, ubah status)
--
-- Setiap fungsi berjalan dalam satu transaksi: mengunci baris kasus, memastikan status masih seperti yang
-- diperiksa server (aturan transisi tetap di src/domain/status.ts), memastikan petugas memang ditugaskan,
-- lalu menulis data dan status_events sekaligus. Dua petugas atau dua koordinator yang bertindak bersamaan
-- tidak bisa menghasilkan data setengah jadi. Hanya server (service_role) yang boleh memanggil.
--
-- Galat dilempar dengan pesan kode stabil (mis. STATUS_CHANGED) yang dipetakan ke pesan Indonesia di server.
--
-- Rollback (urutan terbalik):
--   DROP FUNCTION IF EXISTS public.staff_change_status(text, text, text, uuid, text);
--   DROP FUNCTION IF EXISTS public.staff_finish_repair(text, uuid, text, numeric, bigint, text, text, integer, boolean);
--   DROP FUNCTION IF EXISTS public.staff_start_repair(text, uuid);
--   DROP FUNCTION IF EXISTS public.staff_schedule(text, timestamptz, timestamptz, uuid, uuid[]);
--   DROP FUNCTION IF EXISTS public.staff_submit_assessment(text, uuid, numeric, bigint, text, smallint, text);
--   DROP FUNCTION IF EXISTS public.staff_submit_verification(text, uuid, boolean, smallint, numeric, text, text, double precision, double precision, double precision, boolean, text, text, integer, boolean);
--   DROP FUNCTION IF EXISTS public.staff_assign(text, text, text, uuid, uuid, text);
--   DROP FUNCTION IF EXISTS public.staff_is_crew(text, uuid);
--   DROP FUNCTION IF EXISTS public.staff_lock_kasus(text, text);
--   DROP INDEX IF EXISTS public.idx_jadwal_start;
--   DROP INDEX IF EXISTS public.idx_kasus_assigned_estimator;
--   DROP INDEX IF EXISTS public.idx_kasus_assigned_verifier;

SET search_path = public, extensions;

-- Daftar tugas petugas dan kalender koordinator
CREATE INDEX IF NOT EXISTS idx_kasus_assigned_verifier ON public.kasus (assigned_verifier_id) WHERE assigned_verifier_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_kasus_assigned_estimator ON public.kasus (assigned_estimator_id) WHERE assigned_estimator_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_jadwal_start ON public.jadwal (scheduled_start);

-- Kunci baris kasus dan pastikan statusnya masih sama dengan yang diperiksa server.
CREATE OR REPLACE FUNCTION public.staff_lock_kasus(p_kasus_id text, p_expected_status text)
RETURNS public.kasus
LANGUAGE plpgsql
SET search_path = public, extensions
AS $$
DECLARE
  v_kasus public.kasus;
BEGIN
  SELECT * INTO v_kasus FROM public.kasus WHERE id = p_kasus_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'KASUS_NOT_FOUND';
  END IF;
  IF v_kasus.status <> p_expected_status THEN
    RAISE EXCEPTION 'STATUS_CHANGED';
  END IF;
  RETURN v_kasus;
END;
$$;

-- Koordinator menugaskan satu petugas untuk verifikasi (DILAPORKAN -> MENUNGGU_VERIFIKASI)
-- atau penilaian (TERVERIFIKASI -> DALAM_PENILAIAN).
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

-- Petugas yang ditugaskan mengirim hasil verifikasi lapangan beserta foto kedatangan (bila ada).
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
  );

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

-- Petugas penilai mengirim estimasi; status tetap DALAM_PENILAIAN sampai koordinator menjadwalkan.
CREATE OR REPLACE FUNCTION public.staff_submit_assessment(
  p_kasus_id text,
  p_petugas_id uuid,
  p_duration numeric,
  p_cost bigint,
  p_materials text,
  p_crew smallint,
  p_notes text
)
RETURNS void
LANGUAGE plpgsql
SET search_path = public, extensions
AS $$
DECLARE
  v_kasus public.kasus;
BEGIN
  v_kasus := public.staff_lock_kasus(p_kasus_id, 'DALAM_PENILAIAN');
  IF v_kasus.assigned_estimator_id IS DISTINCT FROM p_petugas_id THEN
    RAISE EXCEPTION 'NOT_ASSIGNED';
  END IF;
  IF EXISTS (SELECT 1 FROM public.penilaian WHERE kasus_id = p_kasus_id) THEN
    RAISE EXCEPTION 'ALREADY_ASSESSED';
  END IF;

  INSERT INTO public.penilaian (kasus_id, petugas_id, estimated_duration_hours, estimated_cost_idr, materials_needed, crew_size_needed, notes)
  VALUES (p_kasus_id, p_petugas_id, p_duration, p_cost, btrim(p_materials), p_crew, NULLIF(btrim(COALESCE(p_notes, '')), ''));
END;
$$;

-- Koordinator menjadwalkan perbaikan. Baris petugas dikunci supaya dua penjadwalan bersamaan tidak bisa
-- memesan jam yang sama; bentrok diperiksa ulang di sini walau server sudah memeriksanya (FR-43).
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

CREATE OR REPLACE FUNCTION public.staff_is_crew(p_kasus_id text, p_petugas_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SET search_path = public, extensions
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.jadwal j JOIN public.jadwal_petugas jp ON jp.jadwal_id = j.id
    WHERE j.kasus_id = p_kasus_id AND jp.petugas_id = p_petugas_id
  );
$$;

-- Petugas dalam tim menekan Mulai (DIJADWALKAN -> DIKERJAKAN).
CREATE OR REPLACE FUNCTION public.staff_start_repair(p_kasus_id text, p_petugas_id uuid)
RETURNS void
LANGUAGE plpgsql
SET search_path = public, extensions
AS $$
BEGIN
  PERFORM public.staff_lock_kasus(p_kasus_id, 'DIJADWALKAN');
  IF NOT public.staff_is_crew(p_kasus_id, p_petugas_id) THEN
    RAISE EXCEPTION 'NOT_ASSIGNED';
  END IF;
  UPDATE public.kasus SET status = 'DIKERJAKAN', updated_at = now() WHERE id = p_kasus_id;
  INSERT INTO public.status_events (kasus_id, from_status, to_status, actor_id, actor_role, note)
  VALUES (p_kasus_id, 'DIJADWALKAN', 'DIKERJAKAN', p_petugas_id, 'petugas', 'Pekerjaan dimulai');
END;
$$;

-- Petugas dalam tim menyelesaikan pekerjaan dengan foto sesudah (DIKERJAKAN -> SELESAI).
CREATE OR REPLACE FUNCTION public.staff_finish_repair(
  p_kasus_id text,
  p_petugas_id uuid,
  p_note text,
  p_actual_hours numeric,
  p_actual_cost bigint,
  p_photo_path text,
  p_photo_mime text,
  p_photo_size integer,
  p_photo_exif_stripped boolean
)
RETURNS void
LANGUAGE plpgsql
SET search_path = public, extensions
AS $$
BEGIN
  PERFORM public.staff_lock_kasus(p_kasus_id, 'DIKERJAKAN');
  IF NOT public.staff_is_crew(p_kasus_id, p_petugas_id) THEN
    RAISE EXCEPTION 'NOT_ASSIGNED';
  END IF;
  IF p_photo_path IS NULL OR char_length(btrim(COALESCE(p_note, ''))) = 0 THEN
    RAISE EXCEPTION 'FINISH_EVIDENCE_REQUIRED';
  END IF;

  INSERT INTO public.bukti (kasus_id, stage, media_kind, mime_type, storage_path, size_bytes, exif_stripped, uploaded_by)
  VALUES (p_kasus_id, 'selesai', 'photo', p_photo_mime, p_photo_path, p_photo_size, p_photo_exif_stripped, p_petugas_id);

  UPDATE public.penilaian
  SET actual_duration_hours = COALESCE(p_actual_hours, actual_duration_hours),
      actual_cost_idr = COALESCE(p_actual_cost, actual_cost_idr)
  WHERE kasus_id = p_kasus_id;

  UPDATE public.kasus SET status = 'SELESAI', updated_at = now() WHERE id = p_kasus_id;
  INSERT INTO public.status_events (kasus_id, from_status, to_status, actor_id, actor_role, note)
  VALUES (p_kasus_id, 'DIKERJAKAN', 'SELESAI', p_petugas_id, 'petugas', btrim(p_note));
END;
$$;

-- Koordinator mengubah status secara manual dengan alasan (izin dicek di server lewat canOverrideStatus).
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
  PERFORM public.staff_lock_kasus(p_kasus_id, p_expected_status);
  IF char_length(btrim(COALESCE(p_reason, ''))) < 3 THEN
    RAISE EXCEPTION 'REASON_REQUIRED';
  END IF;
  UPDATE public.kasus
  SET status = p_to_status,
      rejected_reason = CASE WHEN p_to_status = 'DITOLAK' THEN btrim(p_reason) WHEN p_to_status = 'DILAPORKAN' THEN NULL ELSE rejected_reason END,
      updated_at = now()
  WHERE id = p_kasus_id;
  INSERT INTO public.status_events (kasus_id, from_status, to_status, actor_id, actor_role, note)
  VALUES (p_kasus_id, p_expected_status, p_to_status, p_actor_id, 'koordinator', btrim(p_reason));
END;
$$;

REVOKE ALL ON FUNCTION public.staff_lock_kasus(text, text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.staff_is_crew(text, uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.staff_assign(text, text, text, uuid, uuid, text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.staff_submit_verification(text, uuid, boolean, smallint, numeric, text, text, double precision, double precision, double precision, boolean, text, text, integer, boolean) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.staff_submit_assessment(text, uuid, numeric, bigint, text, smallint, text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.staff_schedule(text, timestamptz, timestamptz, uuid, uuid[]) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.staff_start_repair(text, uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.staff_finish_repair(text, uuid, text, numeric, bigint, text, text, integer, boolean) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.staff_change_status(text, text, text, uuid, text) FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.staff_lock_kasus(text, text) TO service_role;
GRANT EXECUTE ON FUNCTION public.staff_is_crew(text, uuid) TO service_role;
GRANT EXECUTE ON FUNCTION public.staff_assign(text, text, text, uuid, uuid, text) TO service_role;
GRANT EXECUTE ON FUNCTION public.staff_submit_verification(text, uuid, boolean, smallint, numeric, text, text, double precision, double precision, double precision, boolean, text, text, integer, boolean) TO service_role;
GRANT EXECUTE ON FUNCTION public.staff_submit_assessment(text, uuid, numeric, bigint, text, smallint, text) TO service_role;
GRANT EXECUTE ON FUNCTION public.staff_schedule(text, timestamptz, timestamptz, uuid, uuid[]) TO service_role;
GRANT EXECUTE ON FUNCTION public.staff_start_repair(text, uuid) TO service_role;
GRANT EXECUTE ON FUNCTION public.staff_finish_repair(text, uuid, text, numeric, bigint, text, text, integer, boolean) TO service_role;
GRANT EXECUTE ON FUNCTION public.staff_change_status(text, text, text, uuid, text) TO service_role;
