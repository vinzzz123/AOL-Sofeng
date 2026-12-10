-- LaporRW Tahap 1: Fungsi PostGIS, operasi kasus/laporan, RLS per peran, view publik aman, dan Storage policies
SET search_path = public, extensions;

CREATE OR REPLACE FUNCTION public.current_user_role()
RETURNS text
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT role
  FROM public.users
  WHERE id = auth.uid()
    AND is_active = true
  LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION public.is_staff()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE(public.current_user_role() IN ('petugas', 'koordinator'), false);
$$;

CREATE OR REPLACE FUNCTION public.is_koordinator()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE(public.current_user_role() = 'koordinator', false);
$$;

-- Cari kasus aktif dalam radius p_radius_m meter menggunakan PostGIS geography
CREATE OR REPLACE FUNCTION public.find_active_kasus_near(
  p_lat double precision,
  p_lng double precision,
  p_radius_m double precision,
  p_damage_types text[] DEFAULT NULL,
  p_limit integer DEFAULT 5
)
RETURNS TABLE (
  kasus_id text,
  damage_type text,
  lat double precision,
  lng double precision,
  status text,
  priority_score integer,
  priority_label text,
  distinct_reporters integer,
  distance_meters double precision,
  created_at timestamptz
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, extensions
AS $$
  WITH target AS (
    SELECT ST_SetSRID(ST_MakePoint(p_lng, p_lat), 4326)::geography AS point
  )
  SELECT
    k.id AS kasus_id,
    k.damage_type,
    k.lat,
    k.lng,
    k.status,
    k.priority_score,
    k.priority_label,
    k.distinct_reporters,
    ST_Distance(k.location, t.point) AS distance_meters,
    k.created_at
  FROM public.kasus k
  CROSS JOIN target t
  WHERE k.status NOT IN ('SELESAI', 'DITOLAK')
    AND k.duplicate_flag <> 'merged'
    AND (p_damage_types IS NULL OR k.damage_type = ANY(p_damage_types))
    AND ST_DWithin(k.location, t.point, p_radius_m)
  ORDER BY distance_meters ASC, k.created_at DESC
  LIMIT GREATEST(1, LEAST(COALESCE(p_limit, 5), 25));
$$;

-- Hitung ulang jumlah pelapor unik (1 akun / nomor HP dihitung 1 kali per kasus)
CREATE OR REPLACE FUNCTION public.recount_kasus_reporters(p_kasus_id text)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_count integer;
BEGIN
  IF COALESCE(auth.role(), '') = 'anon' THEN
    RAISE EXCEPTION 'Akses anonim ditolak' USING ERRCODE = '42501';
  END IF;

  IF COALESCE(auth.role(), '') = 'authenticated' AND NOT public.is_staff() THEN
    RAISE EXCEPTION 'Hanya staf atau server yang boleh menghitung ulang pelapor' USING ERRCODE = '42501';
  END IF;

  SELECT COUNT(DISTINCT reporter_id)::integer
  INTO v_count
  FROM public.laporan
  WHERE kasus_id = p_kasus_id;

  UPDATE public.kasus
  SET distinct_reporters = COALESCE(v_count, 0),
      updated_at = now()
  WHERE id = p_kasus_id;

  RETURN COALESCE(v_count, 0);
END;
$$;

-- Tautkan laporan ke kasus target (digunakan AI merge atau koordinator)
CREATE OR REPLACE FUNCTION public.link_laporan_to_kasus(
  p_laporan_id text,
  p_target_kasus_id text,
  p_similarity_score double precision DEFAULT NULL,
  p_reason text DEFAULT NULL,
  p_actor_id uuid DEFAULT NULL
)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_laporan record;
  v_old_status text;
  v_target_status text;
  v_remaining integer;
  v_actor uuid;
  v_actor_role text;
BEGIN
  IF COALESCE(auth.role(), '') = 'anon' THEN
    RAISE EXCEPTION 'Akses anonim ditolak' USING ERRCODE = '42501';
  END IF;

  IF COALESCE(auth.role(), '') = 'authenticated' AND NOT public.is_koordinator() THEN
    RAISE EXCEPTION 'Hanya koordinator atau server yang boleh menautkan laporan'
      USING ERRCODE = '42501';
  END IF;

  SELECT id, kasus_id, reporter_id
  INTO v_laporan
  FROM public.laporan
  WHERE id = p_laporan_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Laporan % tidak ditemukan', p_laporan_id;
  END IF;

  SELECT status
  INTO v_target_status
  FROM public.kasus
  WHERE id = p_target_kasus_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Kasus target % tidak ditemukan', p_target_kasus_id;
  END IF;

  IF v_target_status IN ('SELESAI', 'DITOLAK') THEN
    RAISE EXCEPTION 'Kasus target % sudah ditutup (%)', p_target_kasus_id, v_target_status;
  END IF;

  IF v_laporan.kasus_id = p_target_kasus_id THEN
    PERFORM public.recount_kasus_reporters(p_target_kasus_id);
    RETURN p_target_kasus_id;
  END IF;

  SELECT status
  INTO v_old_status
  FROM public.kasus
  WHERE id = v_laporan.kasus_id
  FOR UPDATE;

  UPDATE public.laporan
  SET kasus_id = p_target_kasus_id,
      merged_from_kasus_id = v_laporan.kasus_id,
      ai_similarity_score = COALESCE(p_similarity_score, ai_similarity_score),
      ai_similarity_reason = COALESCE(p_reason, ai_similarity_reason)
  WHERE id = p_laporan_id;

  UPDATE public.bukti
  SET kasus_id = p_target_kasus_id
  WHERE laporan_id = p_laporan_id;

  PERFORM public.recount_kasus_reporters(p_target_kasus_id);
  v_remaining := public.recount_kasus_reporters(v_laporan.kasus_id);

  IF v_remaining = 0 AND v_old_status NOT IN ('SELESAI', 'DITOLAK') THEN
    v_actor := COALESCE(p_actor_id, auth.uid(), v_laporan.reporter_id);
    v_actor_role := CASE WHEN p_actor_id IS NULL AND auth.uid() IS NULL THEN 'system' ELSE 'koordinator' END;

    UPDATE public.kasus
    SET status = 'DITOLAK',
        duplicate_flag = 'merged',
        possible_duplicate_of = p_target_kasus_id,
        rejected_reason = 'Digabung ke ' || p_target_kasus_id,
        updated_at = now()
    WHERE id = v_laporan.kasus_id;

    INSERT INTO public.status_events (kasus_id, from_status, to_status, actor_id, actor_role, note)
    VALUES (
      v_laporan.kasus_id,
      v_old_status,
      'DITOLAK',
      v_actor,
      v_actor_role,
      COALESCE(p_reason, 'Digabung otomatis ke kasus ' || p_target_kasus_id)
    );
  END IF;

  RETURN p_target_kasus_id;
END;
$$;

-- Pisahkan laporan yang salah digabung menjadi kasus baru (FR-44)
CREATE OR REPLACE FUNCTION public.unlink_laporan_from_kasus(
  p_laporan_id text,
  p_actor_id uuid,
  p_reason text
)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_laporan record;
  v_actor_role text;
  v_new_kasus_id text;
  v_old_kasus_id text;
  v_old_laporan_count integer;
BEGIN
  IF p_reason IS NULL OR char_length(btrim(p_reason)) = 0 THEN
    RAISE EXCEPTION 'Alasan pemisahan laporan wajib diisi';
  END IF;

  IF COALESCE(auth.role(), '') = 'anon' THEN
    RAISE EXCEPTION 'Akses anonim ditolak' USING ERRCODE = '42501';
  END IF;

  IF COALESCE(auth.role(), '') = 'authenticated' AND NOT public.is_koordinator() THEN
    RAISE EXCEPTION 'Hanya koordinator yang dapat memisahkan laporan'
      USING ERRCODE = '42501';
  END IF;

  SELECT role INTO v_actor_role
  FROM public.users
  WHERE id = p_actor_id AND is_active = true;

  IF v_actor_role IS DISTINCT FROM 'koordinator' THEN
    RAISE EXCEPTION 'Aktor pemisahan harus memiliki peran koordinator'
      USING ERRCODE = '42501';
  END IF;

  SELECT *
  INTO v_laporan
  FROM public.laporan
  WHERE id = p_laporan_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Laporan % tidak ditemukan', p_laporan_id;
  END IF;

  v_old_kasus_id := v_laporan.kasus_id;

  SELECT COUNT(*)::integer
  INTO v_old_laporan_count
  FROM public.laporan
  WHERE kasus_id = v_old_kasus_id;

  IF v_old_laporan_count <= 1 THEN
    RAISE EXCEPTION 'Laporan % adalah satu-satunya laporan pada kasus % sehingga tidak dapat dipisahkan', p_laporan_id, v_old_kasus_id;
  END IF;

  INSERT INTO public.kasus (
    damage_type,
    lat,
    lng,
    status,
    priority_score,
    priority_label,
    priority_reason,
    priority_source,
    distinct_reporters
  )
  VALUES (
    v_laporan.damage_type,
    v_laporan.lat,
    v_laporan.lng,
    'DILAPORKAN',
    0,
    'P4',
    'Dipisah manual dari kasus ' || v_old_kasus_id,
    'baseline',
    1
  )
  RETURNING id INTO v_new_kasus_id;

  UPDATE public.laporan
  SET kasus_id = v_new_kasus_id,
      merged_from_kasus_id = NULL,
      ai_similarity_score = NULL,
      ai_similarity_reason = 'Dipisah manual: ' || btrim(p_reason)
  WHERE id = p_laporan_id;

  UPDATE public.bukti
  SET kasus_id = v_new_kasus_id
  WHERE laporan_id = p_laporan_id;

  PERFORM public.recount_kasus_reporters(v_old_kasus_id);
  PERFORM public.recount_kasus_reporters(v_new_kasus_id);

  INSERT INTO public.status_events (kasus_id, from_status, to_status, actor_id, actor_role, note)
  VALUES (
    v_new_kasus_id,
    NULL,
    'DILAPORKAN',
    p_actor_id,
    'koordinator',
    'Dipisah dari ' || v_old_kasus_id || ': ' || btrim(p_reason)
  );

  RETURN v_new_kasus_id;
END;
$$;

-- Set skor prioritas kasus dengan perlindungan koreksi manual koordinator (FR-65)
CREATE OR REPLACE FUNCTION public.set_kasus_priority(
  p_kasus_id text,
  p_score integer,
  p_label text,
  p_reason text,
  p_source text,
  p_force_manual boolean DEFAULT false
)
RETURNS TABLE (
  updated boolean,
  skip_reason text
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_locked boolean;
BEGIN
  IF COALESCE(auth.role(), '') = 'anon' THEN
    RAISE EXCEPTION 'Akses anonim ditolak' USING ERRCODE = '42501';
  END IF;

  IF COALESCE(auth.role(), '') = 'authenticated' AND NOT public.is_koordinator() THEN
    RAISE EXCEPTION 'Hanya koordinator atau server yang boleh mengubah prioritas kasus'
      USING ERRCODE = '42501';
  END IF;

  IF p_score < 0 OR p_score > 100 THEN
    RAISE EXCEPTION 'Skor prioritas harus antara 0 dan 100';
  END IF;

  IF p_label NOT IN ('P1', 'P2', 'P3', 'P4') THEN
    RAISE EXCEPTION 'Label prioritas tidak valid: %', p_label;
  END IF;

  IF p_source NOT IN ('ai', 'baseline', 'manual') THEN
    RAISE EXCEPTION 'Sumber prioritas tidak valid: %', p_source;
  END IF;

  SELECT priority_locked_manual
  INTO v_locked
  FROM public.kasus
  WHERE id = p_kasus_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Kasus % tidak ditemukan', p_kasus_id;
  END IF;

  IF v_locked AND p_source <> 'manual' AND NOT p_force_manual THEN
    RETURN QUERY SELECT false, 'locked_by_manual_override'::text;
    RETURN;
  END IF;

  UPDATE public.kasus
  SET priority_score = p_score,
      priority_label = p_label,
      priority_reason = left(COALESCE(NULLIF(btrim(p_reason), ''), 'Skor diperbarui'), 200),
      priority_source = p_source,
      priority_locked_manual = CASE
        WHEN p_source = 'manual' THEN true
        WHEN p_force_manual THEN false
        ELSE priority_locked_manual
      END,
      updated_at = now()
  WHERE id = p_kasus_id;

  RETURN QUERY SELECT true, NULL::text;
END;
$$;

-- Batasi hak eksekusi RPC sensitif agar anon tidak pernah bisa memanggil SECURITY DEFINER
REVOKE ALL ON FUNCTION public.find_active_kasus_near(double precision, double precision, double precision, text[], integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.find_active_kasus_near(double precision, double precision, double precision, text[], integer) TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.recount_kasus_reporters(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.recount_kasus_reporters(text) TO service_role;

REVOKE ALL ON FUNCTION public.link_laporan_to_kasus(text, text, double precision, text, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.link_laporan_to_kasus(text, text, double precision, text, uuid) TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.unlink_laporan_from_kasus(text, uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.unlink_laporan_from_kasus(text, uuid, text) TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.set_kasus_priority(text, integer, text, text, text, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.set_kasus_priority(text, integer, text, text, text, boolean) TO authenticated, service_role;

-- Aktifkan Row-Level Security di seluruh tabel
ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.kasus ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.laporan ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bukti ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.verifikasi ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.penilaian ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.jadwal ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.jadwal_petugas ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.status_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ai_runs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.rate_limit_events ENABLE ROW LEVEL SECURITY;

-- Kebijakan RLS tabel users (FR-03: nomor HP hanya bisa dilihat pemilik & koordinator)
DROP POLICY IF EXISTS users_select_own_or_koordinator ON public.users;
CREATE POLICY users_select_own_or_koordinator
  ON public.users
  FOR SELECT
  TO authenticated
  USING (id = auth.uid() OR public.is_koordinator());

DROP POLICY IF EXISTS users_update_own_safe_fields ON public.users;
CREATE POLICY users_update_own_safe_fields
  ON public.users
  FOR UPDATE
  TO authenticated
  USING (id = auth.uid())
  WITH CHECK (
    id = auth.uid()
    AND role = (SELECT u.role FROM public.users u WHERE u.id = auth.uid())
    AND is_active = (SELECT u.is_active FROM public.users u WHERE u.id = auth.uid())
    AND phone IS NOT DISTINCT FROM (SELECT u.phone FROM public.users u WHERE u.id = auth.uid())
    AND email IS NOT DISTINCT FROM (SELECT u.email FROM public.users u WHERE u.id = auth.uid())
  );

DROP POLICY IF EXISTS users_manage_koordinator ON public.users;
CREATE POLICY users_manage_koordinator
  ON public.users
  FOR ALL
  TO authenticated
  USING (public.is_koordinator())
  WITH CHECK (public.is_koordinator());

-- Kebijakan RLS tabel kasus
DROP POLICY IF EXISTS kasus_select_staff_or_reporter ON public.kasus;
CREATE POLICY kasus_select_staff_or_reporter
  ON public.kasus
  FOR SELECT
  TO authenticated
  USING (
    public.is_staff()
    OR EXISTS (
      SELECT 1
      FROM public.laporan l
      WHERE l.kasus_id = kasus.id
        AND l.reporter_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS kasus_insert_warga_or_koordinator ON public.kasus;
CREATE POLICY kasus_insert_warga_or_koordinator
  ON public.kasus
  FOR INSERT
  TO authenticated
  WITH CHECK (public.current_user_role() IN ('warga', 'koordinator'));

DROP POLICY IF EXISTS kasus_update_staff ON public.kasus;
CREATE POLICY kasus_update_staff
  ON public.kasus
  FOR UPDATE
  TO authenticated
  USING (public.is_staff())
  WITH CHECK (public.is_staff());

-- Kebijakan RLS tabel laporan
DROP POLICY IF EXISTS laporan_select_own_or_staff ON public.laporan;
CREATE POLICY laporan_select_own_or_staff
  ON public.laporan
  FOR SELECT
  TO authenticated
  USING (reporter_id = auth.uid() OR public.is_staff());

DROP POLICY IF EXISTS laporan_insert_own_warga ON public.laporan;
CREATE POLICY laporan_insert_own_warga
  ON public.laporan
  FOR INSERT
  TO authenticated
  WITH CHECK (
    reporter_id = auth.uid()
    AND public.current_user_role() = 'warga'
  );

-- Kebijakan RLS tabel bukti (FR-68: koordinator dapat menyembunyikan foto)
DROP POLICY IF EXISTS bukti_select_staff_or_uploader ON public.bukti;
CREATE POLICY bukti_select_staff_or_uploader
  ON public.bukti
  FOR SELECT
  TO authenticated
  USING (public.is_staff() OR uploaded_by = auth.uid());

DROP POLICY IF EXISTS bukti_insert_authenticated_owner ON public.bukti;
CREATE POLICY bukti_insert_authenticated_owner
  ON public.bukti
  FOR INSERT
  TO authenticated
  WITH CHECK (uploaded_by = auth.uid());

DROP POLICY IF EXISTS bukti_update_koordinator_only ON public.bukti;
CREATE POLICY bukti_update_koordinator_only
  ON public.bukti
  FOR UPDATE
  TO authenticated
  USING (public.is_koordinator())
  WITH CHECK (public.is_koordinator());

-- Kebijakan RLS tabel verifikasi (GPS petugas hanya untuk staf, NFR-06)
DROP POLICY IF EXISTS verifikasi_select_staff_only ON public.verifikasi;
CREATE POLICY verifikasi_select_staff_only
  ON public.verifikasi
  FOR SELECT
  TO authenticated
  USING (public.is_staff());

DROP POLICY IF EXISTS verifikasi_write_staff ON public.verifikasi;
CREATE POLICY verifikasi_write_staff
  ON public.verifikasi
  FOR ALL
  TO authenticated
  USING (
    public.is_koordinator()
    OR (public.current_user_role() = 'petugas' AND petugas_id = auth.uid())
  )
  WITH CHECK (
    public.is_koordinator()
    OR (public.current_user_role() = 'petugas' AND petugas_id = auth.uid())
  );

-- Kebijakan RLS tabel penilaian (estimasi biaya hanya untuk staf, FR-24)
DROP POLICY IF EXISTS penilaian_select_staff_only ON public.penilaian;
CREATE POLICY penilaian_select_staff_only
  ON public.penilaian
  FOR SELECT
  TO authenticated
  USING (public.is_staff());

DROP POLICY IF EXISTS penilaian_write_staff ON public.penilaian;
CREATE POLICY penilaian_write_staff
  ON public.penilaian
  FOR ALL
  TO authenticated
  USING (
    public.is_koordinator()
    OR (public.current_user_role() = 'petugas' AND petugas_id = auth.uid())
  )
  WITH CHECK (
    public.is_koordinator()
    OR (public.current_user_role() = 'petugas' AND petugas_id = auth.uid())
  );

-- Kebijakan RLS tabel jadwal & jadwal_petugas
DROP POLICY IF EXISTS jadwal_select_staff_only ON public.jadwal;
CREATE POLICY jadwal_select_staff_only
  ON public.jadwal
  FOR SELECT
  TO authenticated
  USING (public.is_staff());

DROP POLICY IF EXISTS jadwal_manage_koordinator ON public.jadwal;
CREATE POLICY jadwal_manage_koordinator
  ON public.jadwal
  FOR ALL
  TO authenticated
  USING (public.is_koordinator())
  WITH CHECK (public.is_koordinator());

DROP POLICY IF EXISTS jadwal_petugas_select_staff_only ON public.jadwal_petugas;
CREATE POLICY jadwal_petugas_select_staff_only
  ON public.jadwal_petugas
  FOR SELECT
  TO authenticated
  USING (public.is_staff());

DROP POLICY IF EXISTS jadwal_petugas_manage_koordinator ON public.jadwal_petugas;
CREATE POLICY jadwal_petugas_manage_koordinator
  ON public.jadwal_petugas
  FOR ALL
  TO authenticated
  USING (public.is_koordinator())
  WITH CHECK (public.is_koordinator());

-- Kebijakan RLS tabel status_events
DROP POLICY IF EXISTS status_events_select_staff_or_reporter ON public.status_events;
CREATE POLICY status_events_select_staff_or_reporter
  ON public.status_events
  FOR SELECT
  TO authenticated
  USING (
    public.is_staff()
    OR EXISTS (
      SELECT 1
      FROM public.laporan l
      WHERE l.kasus_id = status_events.kasus_id
        AND l.reporter_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS status_events_insert_actor ON public.status_events;
CREATE POLICY status_events_insert_actor
  ON public.status_events
  FOR INSERT
  TO authenticated
  WITH CHECK (
    public.is_staff()
    OR (actor_id = auth.uid() AND to_status = 'DILAPORKAN')
  );

-- Kebijakan RLS tabel ai_runs (khusus koordinator, service_role bypasses RLS)
DROP POLICY IF EXISTS ai_runs_select_koordinator_only ON public.ai_runs;
CREATE POLICY ai_runs_select_koordinator_only
  ON public.ai_runs
  FOR SELECT
  TO authenticated
  USING (public.is_koordinator());

-- rate_limit_events: tidak diberi policy anon/authenticated (hanya service_role yang mengakses)

-- View publik aman bebas PII (tanpa phone, email, actor_id, GPS petugas, biaya, atau foto tersembunyi)
CREATE OR REPLACE VIEW public.public_kasus_summary AS
SELECT
  k.id,
  k.damage_type,
  k.lat,
  k.lng,
  k.address_hint,
  k.status,
  k.priority_score,
  k.priority_label,
  k.priority_reason,
  k.severity,
  k.distinct_reporters,
  k.rejected_reason,
  k.created_at,
  k.updated_at
FROM public.kasus k
WHERE k.duplicate_flag <> 'merged';

CREATE OR REPLACE VIEW public.public_laporan_summary AS
SELECT
  l.id,
  l.kasus_id,
  l.damage_type,
  l.description,
  COALESCE(NULLIF(btrim(u.display_name), ''), 'Warga') AS reporter_name,
  l.created_at
FROM public.laporan l
JOIN public.users u ON u.id = l.reporter_id;

CREATE OR REPLACE VIEW public.public_bukti_summary AS
SELECT
  b.id,
  b.kasus_id,
  b.laporan_id,
  b.stage,
  b.media_kind,
  b.mime_type,
  b.storage_path,
  b.duration_seconds,
  b.created_at
FROM public.bukti b
WHERE NOT b.hidden_by_boss;

CREATE OR REPLACE VIEW public.public_status_events AS
SELECT
  se.id,
  se.kasus_id,
  se.from_status,
  se.to_status,
  se.actor_role,
  se.note,
  se.created_at
FROM public.status_events se;

CREATE OR REPLACE VIEW public.public_verifikasi_summary AS
SELECT
  v.kasus_id,
  v.severity,
  v.estimated_duration_hours,
  v.is_valid,
  v.rejected_reason,
  v.notes,
  v.verified_at
FROM public.verifikasi v;

CREATE OR REPLACE VIEW public.public_penilaian_summary AS
SELECT
  p.kasus_id,
  p.estimated_duration_hours,
  p.materials_needed,
  p.crew_size_needed,
  p.notes,
  p.assessed_at
FROM public.penilaian p;

CREATE OR REPLACE VIEW public.public_jadwal_summary AS
SELECT
  j.kasus_id,
  j.scheduled_start,
  j.scheduled_end,
  j.created_at
FROM public.jadwal j;

GRANT SELECT ON public.public_kasus_summary TO anon, authenticated;
GRANT SELECT ON public.public_laporan_summary TO anon, authenticated;
GRANT SELECT ON public.public_bukti_summary TO anon, authenticated;
GRANT SELECT ON public.public_status_events TO anon, authenticated;
GRANT SELECT ON public.public_verifikasi_summary TO anon, authenticated;
GRANT SELECT ON public.public_penilaian_summary TO anon, authenticated;
GRANT SELECT ON public.public_jadwal_summary TO anon, authenticated;

-- Bucket Storage dan kebijakan akses objek
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES
  (
    'laporan-staging',
    'laporan-staging',
    false,
    52428800,
    ARRAY['image/jpeg', 'image/png', 'image/webp', 'video/mp4']
  ),
  (
    'laporan-media',
    'laporan-media',
    false,
    52428800,
    ARRAY['image/jpeg', 'image/png', 'image/webp', 'video/mp4']
  )
ON CONFLICT (id) DO NOTHING;

DROP POLICY IF EXISTS staging_insert_own_folder ON storage.objects;
CREATE POLICY staging_insert_own_folder
  ON storage.objects
  FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id = 'laporan-staging'
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

DROP POLICY IF EXISTS staging_select_own_folder ON storage.objects;
CREATE POLICY staging_select_own_folder
  ON storage.objects
  FOR SELECT
  TO authenticated
  USING (
    bucket_id = 'laporan-staging'
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

DROP POLICY IF EXISTS media_select_visible_or_staff ON storage.objects;
CREATE POLICY media_select_visible_or_staff
  ON storage.objects
  FOR SELECT
  TO authenticated
  USING (
    bucket_id = 'laporan-media'
    AND (
      public.is_staff()
      OR EXISTS (
        SELECT 1
        FROM public.bukti b
        WHERE b.storage_path = name
          AND NOT b.hidden_by_boss
      )
    )
  );
