-- ============================================================================
-- DATA SIMULASI / CONTOH DEMO (marked as examples - BUKAN data warga asli)
-- ============================================================================
-- Catatan pairing Auth Supabase:
-- 1. Warga memakai Test Phone Numbers di Supabase Dashboard -> Auth -> Phone:
--    628110000011=123456, 628110000012=123456, 628110000013=123456
--    Supabase Auth menyimpan nomor tanpa '+' (auth.users.phone = '62...') dan provider_id identitas phone = id user;
--    public.users.phone tetap format aplikasi '+62...' (normalizePhoneNumber). Format '+62' di auth.users membuat
--    Auth tidak menemukan akun seed, membuat user baru, lalu profil gagal disimpan (temuan uji browser F4).
-- 2. Staff (Koordinator & Petugas) di-seed dengan password demo: DemoStaff123!
--    Untuk environment baru, Anda juga dapat membuat staff lewat POST /api/staff/users.

SET search_path = public, extensions, auth;

-- 1. Seed auth.users untuk pairing FK public.users
INSERT INTO auth.users (
  id,
  instance_id,
  aud,
  role,
  email,
  phone,
  encrypted_password,
  email_confirmed_at,
  phone_confirmed_at,
  confirmation_token,
  recovery_token,
  email_change_token_new,
  email_change,
  raw_app_meta_data,
  raw_user_meta_data,
  created_at,
  updated_at
)
VALUES
  (
    '00000000-0000-4000-8000-000000000001',
    '00000000-0000-0000-0000-000000000000',
    'authenticated',
    'authenticated',
    'koordinator.demo@laporrw.local',
    NULL,
    crypt('DemoStaff123!', gen_salt('bf')),
    now(),
    NULL,
    '',
    '',
    '',
    '',
    '{"provider":"email","providers":["email"]}'::jsonb,
    '{"role":"koordinator","display_name":"Ketua RW 05 (Contoh)"}'::jsonb,
    now() - interval '30 days',
    now() - interval '30 days'
  ),
  (
    '00000000-0000-4000-8000-000000000002',
    '00000000-0000-0000-0000-000000000000',
    'authenticated',
    'authenticated',
    'petugas1.demo@laporrw.local',
    NULL,
    crypt('DemoStaff123!', gen_salt('bf')),
    now(),
    NULL,
    '',
    '',
    '',
    '',
    '{"provider":"email","providers":["email"]}'::jsonb,
    '{"role":"petugas","display_name":"Petugas Lapangan 1 (Contoh)"}'::jsonb,
    now() - interval '30 days',
    now() - interval '30 days'
  ),
  (
    '00000000-0000-4000-8000-000000000003',
    '00000000-0000-0000-0000-000000000000',
    'authenticated',
    'authenticated',
    'petugas2.demo@laporrw.local',
    NULL,
    crypt('DemoStaff123!', gen_salt('bf')),
    now(),
    NULL,
    '',
    '',
    '',
    '',
    '{"provider":"email","providers":["email"]}'::jsonb,
    '{"role":"petugas","display_name":"Petugas Lapangan 2 (Contoh)"}'::jsonb,
    now() - interval '30 days',
    now() - interval '30 days'
  ),
  (
    '00000000-0000-4000-8000-000000000011',
    '00000000-0000-0000-0000-000000000000',
    'authenticated',
    'authenticated',
    NULL,
    '628110000011',
    NULL,
    NULL,
    now(),
    '',
    '',
    '',
    '',
    '{"provider":"phone","providers":["phone"]}'::jsonb,
    '{"role":"warga","display_name":"Warga Contoh 1"}'::jsonb,
    now() - interval '25 days',
    now() - interval '25 days'
  ),
  (
    '00000000-0000-4000-8000-000000000012',
    '00000000-0000-0000-0000-000000000000',
    'authenticated',
    'authenticated',
    NULL,
    '628110000012',
    NULL,
    NULL,
    now(),
    '',
    '',
    '',
    '',
    '{"provider":"phone","providers":["phone"]}'::jsonb,
    '{"role":"warga","display_name":"Warga"}'::jsonb,
    now() - interval '25 days',
    now() - interval '25 days'
  ),
  (
    '00000000-0000-4000-8000-000000000013',
    '00000000-0000-0000-0000-000000000000',
    'authenticated',
    'authenticated',
    NULL,
    '628110000013',
    NULL,
    NULL,
    now(),
    '',
    '',
    '',
    '',
    '{"provider":"phone","providers":["phone"]}'::jsonb,
    '{"role":"warga","display_name":"Warga Contoh 3"}'::jsonb,
    now() - interval '25 days',
    now() - interval '25 days'
  )
ON CONFLICT (id) DO NOTHING;

INSERT INTO auth.identities (
  id,
  user_id,
  provider_id,
  identity_data,
  provider,
  last_sign_in_at,
  created_at,
  updated_at
)
VALUES
  ('00000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-000000000001', '{"sub":"00000000-0000-4000-8000-000000000001","email":"koordinator.demo@laporrw.local","email_verified":true}'::jsonb, 'email', now(), now(), now()),
  ('00000000-0000-4000-8000-000000000002', '00000000-0000-4000-8000-000000000002', '00000000-0000-4000-8000-000000000002', '{"sub":"00000000-0000-4000-8000-000000000002","email":"petugas1.demo@laporrw.local","email_verified":true}'::jsonb, 'email', now(), now(), now()),
  ('00000000-0000-4000-8000-000000000003', '00000000-0000-4000-8000-000000000003', '00000000-0000-4000-8000-000000000003', '{"sub":"00000000-0000-4000-8000-000000000003","email":"petugas2.demo@laporrw.local","email_verified":true}'::jsonb, 'email', now(), now(), now()),
  ('00000000-0000-4000-8000-000000000011', '00000000-0000-4000-8000-000000000011', '00000000-0000-4000-8000-000000000011', '{"sub":"00000000-0000-4000-8000-000000000011","phone":"628110000011","phone_verified":true}'::jsonb, 'phone', now(), now(), now()),
  ('00000000-0000-4000-8000-000000000012', '00000000-0000-4000-8000-000000000012', '00000000-0000-4000-8000-000000000012', '{"sub":"00000000-0000-4000-8000-000000000012","phone":"628110000012","phone_verified":true}'::jsonb, 'phone', now(), now(), now()),
  ('00000000-0000-4000-8000-000000000013', '00000000-0000-4000-8000-000000000013', '00000000-0000-4000-8000-000000000013', '{"sub":"00000000-0000-4000-8000-000000000013","phone":"628110000013","phone_verified":true}'::jsonb, 'phone', now(), now(), now())
ON CONFLICT DO NOTHING;

-- 2. Profil public.users (1 Koordinator, 2 Petugas, 3 Warga contoh)
INSERT INTO public.users (id, phone, email, display_name, role, consent_accepted_at, is_active)
VALUES
  ('00000000-0000-4000-8000-000000000001', NULL, 'koordinator.demo@laporrw.local', 'Ketua RW 05 (Contoh)', 'koordinator', now() - interval '30 days', true),
  ('00000000-0000-4000-8000-000000000002', NULL, 'petugas1.demo@laporrw.local', 'Petugas Lapangan 1 (Contoh)', 'petugas', now() - interval '30 days', true),
  ('00000000-0000-4000-8000-000000000003', NULL, 'petugas2.demo@laporrw.local', 'Petugas Lapangan 2 (Contoh)', 'petugas', now() - interval '30 days', true),
  ('00000000-0000-4000-8000-000000000011', '+628110000011', NULL, 'Warga Contoh 1', 'warga', now() - interval '25 days', true),
  ('00000000-0000-4000-8000-000000000012', '+628110000012', NULL, 'Warga', 'warga', now() - interval '25 days', true),
  ('00000000-0000-4000-8000-000000000013', '+628110000013', NULL, 'Warga Contoh 3', 'warga', now() - interval '25 days', true)
ON CONFLICT (id) DO NOTHING;

-- 3. 30 kasus simulasi di 3 area RW 05 Kemanggisan (mencakup semua 8 status + area hotspot berulang)
INSERT INTO public.kasus (
  id, damage_type, lat, lng, address_hint, status,
  priority_score, priority_label, priority_reason, priority_source, priority_locked_manual,
  severity, distinct_reporters, possible_duplicate_of, duplicate_flag,
  assigned_verifier_id, assigned_estimator_id, rejected_reason, created_at
)
VALUES
  -- Area 1: Jalan Anggrek (lubang jalan, lampu mati, pohon tumbang)
  ('KS-0001', 'jalan_rusak', -6.2005, 106.7825, 'Jalan Anggrek No. 12 (Contoh)', 'DALAM_PENILAIAN', 82, 'P1', 'Lubang dalam di jalur sekolah dengan 3 pelapor warga', 'ai', false, 4, 3, NULL, 'none', '00000000-0000-4000-8000-000000000002', '00000000-0000-4000-8000-000000000003', NULL, now() - interval '4 days'),
  ('KS-0002', 'lampu_mati', -6.2009, 106.7831, 'Pertigaan Jalan Anggrek (Contoh)', 'TERVERIFIKASI', 64, 'P2', 'Persimpangan gelap malam hari, dilaporkan 2 warga', 'ai', false, 3, 2, NULL, 'none', '00000000-0000-4000-8000-000000000002', NULL, NULL, now() - interval '3 days'),
  ('KS-0003', 'pohon_tumbang', -6.2012, 106.7820, 'Jalan Anggrek Barat (Contoh)', 'DIJADWALKAN', 88, 'P1', 'Dahan besar miring di atas kabel penerangan jalan', 'manual', true, 4, 1, NULL, 'none', '00000000-0000-4000-8000-000000000002', '00000000-0000-4000-8000-000000000002', NULL, now() - interval '5 days'),

  -- Area 2: Gang Melati (area kerusakan berulang saluran tersumbat untuk hotspot demo)
  ('KS-0004', 'saluran_tersumbat', -6.2045, 106.7790, 'Gang Melati RT 02 (Contoh)', 'SELESAI', 58, 'P2', 'Got tersumbat sedimen lumpur menjelang hujan', 'ai', false, 3, 2, NULL, 'none', '00000000-0000-4000-8000-000000000003', '00000000-0000-4000-8000-000000000003', NULL, now() - interval '22 days'),
  ('KS-0005', 'saluran_tersumbat', -6.2046, 106.7791, 'Gang Melati RT 02 (Contoh)', 'SELESAI', 62, 'P2', 'Saluran air kembali tersumbat sampah plastik', 'ai', false, 3, 1, NULL, 'none', '00000000-0000-4000-8000-000000000002', '00000000-0000-4000-8000-000000000002', NULL, now() - interval '11 days'),
  ('KS-0006', 'saluran_tersumbat', -6.2045, 106.7792, 'Gang Melati RT 02 (Contoh)', 'DILAPORKAN', 68, 'P2', 'Genangan naik ke jalan saat hujan deras, 2 pelapor', 'baseline', false, NULL, 2, NULL, 'none', NULL, NULL, NULL, now() - interval '8 hours'),
  ('KS-0007', 'sampah_menumpuk', -6.2049, 106.7788, 'Ujung Gang Melati (Contoh)', 'MENUNGGU_VERIFIKASI', 38, 'P3', 'Tumpukan sampah rumah tangga di dekat tikungan', 'ai', false, NULL, 1, NULL, 'none', '00000000-0000-4000-8000-000000000003', NULL, NULL, now() - interval '2 days'),

  -- Area 3: Taman RW 05
  ('KS-0008', 'fasilitas_rusak', -6.1975, 106.7865, 'Taman RW 05 Sisi Timur (Contoh)', 'DIKERJAKAN', 54, 'P2', 'Ayunan anak berkarat dan baut rangka longgar', 'ai', false, 3, 1, NULL, 'none', '00000000-0000-4000-8000-000000000002', '00000000-0000-4000-8000-000000000003', NULL, now() - interval '6 days'),
  ('KS-0009', 'lampu_mati', -6.1978, 106.7869, 'Taman RW 05 Jalur Jogging (Contoh)', 'SELESAI', 44, 'P3', 'Lampu taman padam di area bangku warga', 'ai', false, 2, 1, NULL, 'none', '00000000-0000-4000-8000-000000000003', '00000000-0000-4000-8000-000000000003', NULL, now() - interval '15 days'),
  ('KS-0010', 'lainnya', -6.1981, 106.7861, 'Pos Ronda Taman RW 05 (Contoh)', 'DITOLAK', 20, 'P4', 'Laporan duplikat atau lokasi tidak ditemukan di lapangan', 'baseline', false, NULL, 1, NULL, 'none', '00000000-0000-4000-8000-000000000002', NULL, 'Tidak ditemukan kerusakan saat pengecekan lokasi', now() - interval '9 days'),

  -- Tambahan variasi 20 kasus (KS-0011 s/d KS-0030) di 3 area
  ('KS-0011', 'jalan_rusak', -6.2008, 106.7827, 'Jalan Anggrek RT 01 (Contoh)', 'DILAPORKAN', 52, 'P2', 'Paving blok amblas selebar 1 meter', 'baseline', false, NULL, 1, 'KS-0001', 'possible_duplicate', NULL, NULL, NULL, now() - interval '5 hours'),
  ('KS-0012', 'saluran_tersumbat', -6.2043, 106.7794, 'Gang Melati Tengah (Contoh)', 'MENUNGGU_VERIFIKASI', 51, 'P2', 'Penutup beton got retak dan tersumbat daun', 'ai', false, NULL, 1, NULL, 'none', '00000000-0000-4000-8000-000000000002', NULL, NULL, now() - interval '1 day'),
  ('KS-0013', 'pohon_tumbang', -6.1972, 106.7860, 'Taman RW 05 Pintu Utara (Contoh)', 'TERVERIFIKASI', 77, 'P1', 'Pohon akasia miring ke arah jalan utama', 'ai', false, 4, 1, NULL, 'none', '00000000-0000-4000-8000-000000000003', NULL, NULL, now() - interval '2 days'),
  ('KS-0014', 'sampah_menumpuk', -6.2002, 106.7834, 'Belakang Halte Anggrek (Contoh)', 'DALAM_PENILAIAN', 34, 'P3', 'Sampah kebun menumpuk 3 hari belum diangkut', 'ai', false, 2, 1, NULL, 'none', '00000000-0000-4000-8000-000000000002', '00000000-0000-4000-8000-000000000002', NULL, now() - interval '4 days'),
  ('KS-0015', 'fasilitas_rusak', -6.1979, 106.7872, 'Balai Warga Taman RW 05 (Contoh)', 'DIJADWALKAN', 48, 'P3', 'Atap teras balai warga bocor di satu sudut', 'ai', false, 2, 1, NULL, 'none', '00000000-0000-4000-8000-000000000003', '00000000-0000-4000-8000-000000000003', NULL, now() - interval '7 days'),
  ('KS-0016', 'jalan_rusak', -6.2015, 106.7818, 'Jalan Anggrek Selatan (Contoh)', 'SELESAI', 66, 'P2', 'Lubang aspal ditambal dingin oleh petugas', 'ai', false, 3, 1, NULL, 'none', '00000000-0000-4000-8000-000000000002', '00000000-0000-4000-8000-000000000002', NULL, now() - interval '18 days'),
  ('KS-0017', 'lampu_mati', -6.2047, 106.7795, 'Gang Melati Masjid (Contoh)', 'SELESAI', 55, 'P2', 'Lampu tiang gang mati total', 'ai', false, 3, 1, NULL, 'none', '00000000-0000-4000-8000-000000000003', '00000000-0000-4000-8000-000000000003', NULL, now() - interval '14 days'),
  ('KS-0018', 'saluran_tersumbat', -6.2044, 106.7789, 'Gang Melati RT 02 Blok B (Contoh)', 'SELESAI', 60, 'P2', 'Endapan lumpur menutup mulut gorong-gorong', 'ai', false, 3, 1, NULL, 'none', '00000000-0000-4000-8000-000000000002', '00000000-0000-4000-8000-000000000002', NULL, now() - interval '16 days'),
  ('KS-0019', 'sampah_menumpuk', -6.1974, 106.7868, 'Area Parkir Taman RW 05 (Contoh)', 'SELESAI', 29, 'P3', 'Bak sampah umum penuh berlebih', 'baseline', false, 1, 1, NULL, 'none', '00000000-0000-4000-8000-000000000003', '00000000-0000-4000-8000-000000000003', NULL, now() - interval '19 days'),
  ('KS-0020', 'lainnya', -6.2011, 106.7829, 'Jalan Anggrek Gang 3 (Contoh)', 'DILAPORKAN', 22, 'P4', 'Papan nama jalan miring perlu dikencangkan', 'baseline', false, NULL, 1, NULL, 'none', NULL, NULL, NULL, now() - interval '12 hours'),
  ('KS-0021', 'jalan_rusak', -6.2051, 106.7793, 'Gang Melati Selatan (Contoh)', 'MENUNGGU_VERIFIKASI', 47, 'P3', 'Beton jalan retak memanjang 2 meter', 'ai', false, NULL, 1, NULL, 'none', '00000000-0000-4000-8000-000000000002', NULL, NULL, now() - interval '1 day'),
  ('KS-0022', 'fasilitas_rusak', -6.1977, 106.7863, 'Taman RW 05 Lapangan (Contoh)', 'TERVERIFIKASI', 53, 'P2', 'Pagar kawat lapangan futsal sobek di bawah', 'ai', false, 2, 1, NULL, 'none', '00000000-0000-4000-8000-000000000003', NULL, NULL, now() - interval '3 days'),
  ('KS-0023', 'lampu_mati', -6.2003, 106.7822, 'Jalan Anggrek Timur (Contoh)', 'DIKERJAKAN', 59, 'P2', 'Kabel lampu jalan putus terkena ranting', 'ai', false, 3, 1, NULL, 'none', '00000000-0000-4000-8000-000000000002', '00000000-0000-4000-8000-000000000002', NULL, now() - interval '5 days'),
  ('KS-0024', 'pohon_tumbang', -6.2041, 106.7785, 'Gang Melati Barat (Contoh)', 'SELESAI', 79, 'P1', 'Ranting besar patah menutup sebagian akses motor', 'ai', false, 4, 1, NULL, 'none', '00000000-0000-4000-8000-000000000002', '00000000-0000-4000-8000-000000000003', NULL, now() - interval '13 days'),
  ('KS-0025', 'saluran_tersumbat', -6.1982, 106.7866, 'Taman RW 05 Sisi Selatan (Contoh)', 'DALAM_PENILAIAN', 56, 'P2', 'Drainase taman meluap saat hujan sore', 'ai', false, 3, 1, NULL, 'none', '00000000-0000-4000-8000-000000000003', '00000000-0000-4000-8000-000000000003', NULL, now() - interval '4 days'),
  ('KS-0026', 'sampah_menumpuk', -6.2014, 106.7824, 'Jalan Anggrek Pojok (Contoh)', 'DILAPORKAN', 31, 'P3', 'Karung puing bangunan diletakkan di bahu jalan', 'baseline', false, NULL, 1, NULL, 'none', NULL, NULL, NULL, now() - interval '6 hours'),
  ('KS-0027', 'fasilitas_rusak', -6.2048, 106.7796, 'Pos Kamling Gang Melati (Contoh)', 'SELESAI', 41, 'P3', 'Engsel pintu pos kamling patah', 'ai', false, 2, 1, NULL, 'none', '00000000-0000-4000-8000-000000000002', '00000000-0000-4000-8000-000000000002', NULL, now() - interval '17 days'),
  ('KS-0028', 'jalan_rusak', -6.1973, 106.7870, 'Akses Taman RW 05 (Contoh)', 'SELESAI', 61, 'P2', 'Batu konblok terlepas di tanjakan masuk', 'ai', false, 3, 1, NULL, 'none', '00000000-0000-4000-8000-000000000003', '00000000-0000-4000-8000-000000000003', NULL, now() - interval '20 days'),
  ('KS-0029', 'lainnya', -6.2007, 106.7832, 'Jalan Anggrek Tengah (Contoh)', 'DITOLAK', 18, 'P4', 'Laporan di luar wewenang fasilitas umum RW', 'baseline', false, NULL, 1, NULL, 'none', '00000000-0000-4000-8000-000000000002', NULL, 'Properti pribadi warga, bukan fasilitas umum', now() - interval '10 days'),
  ('KS-0030', 'lampu_mati', -6.2042, 106.7787, 'Gang Melati Utara (Contoh)', 'MENUNGGU_VERIFIKASI', 49, 'P3', 'Lampu sensor gang berkedip lalu padam', 'ai', false, NULL, 1, NULL, 'none', '00000000-0000-4000-8000-000000000003', NULL, NULL, now() - interval '1 day')
ON CONFLICT (id) DO NOTHING;

-- 4. Laporan warga (34 laporan; mencakup penggabungan duplikat pada KS-0001, KS-0002, KS-0004, KS-0006)
INSERT INTO public.laporan (
  id, kasus_id, reporter_id, damage_type, description, lat, lng,
  ai_similarity_score, ai_similarity_reason, created_at
)
VALUES
  ('LP-0001', 'KS-0001', '00000000-0000-4000-8000-000000000011', 'jalan_rusak', 'Lubang aspal sekitar 40 cm di depan rumah nomor 12, bahaya bagi pengendara motor.', -6.2005, 106.7825, NULL, NULL, now() - interval '4 days'),
  ('LP-0002', 'KS-0001', '00000000-0000-4000-8000-000000000012', 'jalan_rusak', 'Jalan berlubang cukup dalam di Jalan Anggrek dekat belokan sekolah.', -6.20052, 106.78253, 0.91, 'Lokasi berjarak 5 m dengan tipe dan deskripsi lubang yang sama', now() - interval '3 days 20 hours'),
  ('LP-0003', 'KS-0001', '00000000-0000-4000-8000-000000000013', 'jalan_rusak', 'Kemarin ada motor hampir jatuh karena lubang di Jalan Anggrek 12.', -6.20048, 106.78248, 0.89, 'Lokasi berjarak 4 m dengan keluhan lubang yang sama', now() - interval '3 days 12 hours'),
  ('LP-0004', 'KS-0002', '00000000-0000-4000-8000-000000000011', 'lampu_mati', 'Lampu PJU pertigaan Anggrek mati sejak dua malam lalu.', -6.2009, 106.7831, NULL, NULL, now() - interval '3 days'),
  ('LP-0005', 'KS-0002', '00000000-0000-4000-8000-000000000012', 'lampu_mati', 'Pertigaan Anggrek gelap gulita malam hari karena lampu tiang mati.', -6.20091, 106.78312, 0.94, 'Tiang lampu sama di pertigaan Jalan Anggrek', now() - interval '2 days 18 hours'),
  ('LP-0006', 'KS-0003', '00000000-0000-4000-8000-000000000013', 'pohon_tumbang', 'Dahan pohon besar patah dan menyentuh kabel penerangan jalan.', -6.2012, 106.7820, NULL, NULL, now() - interval '5 days'),
  ('LP-0007', 'KS-0004', '00000000-0000-4000-8000-000000000011', 'saluran_tersumbat', 'Got Gang Melati RT 02 mampet oleh lumpur.', -6.2045, 106.7790, NULL, NULL, now() - interval '22 days'),
  ('LP-0008', 'KS-0004', '00000000-0000-4000-8000-000000000013', 'saluran_tersumbat', 'Air got di Gang Melati menggenang tidak mengalir.', -6.20452, 106.77902, 0.87, 'Titik saluran sama di Gang Melati RT 02', now() - interval '21 days 20 hours'),
  ('LP-0009', 'KS-0005', '00000000-0000-4000-8000-000000000012', 'saluran_tersumbat', 'Saluran Gang Melati kembali tersumbat sampah plastik.', -6.2046, 106.7791, NULL, NULL, now() - interval '11 days'),
  ('LP-0010', 'KS-0006', '00000000-0000-4000-8000-000000000011', 'saluran_tersumbat', 'Saat hujan deras air got Gang Melati meluap ke teras.', -6.2045, 106.7792, NULL, NULL, now() - interval '8 hours'),
  ('LP-0011', 'KS-0006', '00000000-0000-4000-8000-000000000012', 'saluran_tersumbat', 'Got Gang Melati RT 02 mampet lagi di depan warung.', -6.20451, 106.77919, 0.86, 'Titik saluran yang sama di Gang Melati RT 02', now() - interval '7 hours'),
  ('LP-0012', 'KS-0007', '00000000-0000-4000-8000-000000000013', 'sampah_menumpuk', 'Tumpukan kantong sampah menumpuk di ujung Gang Melati.', -6.2049, 106.7788, NULL, NULL, now() - interval '2 days'),
  ('LP-0013', 'KS-0008', '00000000-0000-4000-8000-000000000011', 'fasilitas_rusak', 'Rantai ayunan di Taman RW 05 hampir putus dan baut kendor.', -6.1975, 106.7865, NULL, NULL, now() - interval '6 days'),
  ('LP-0014', 'KS-0009', '00000000-0000-4000-8000-000000000012', 'lampu_mati', 'Lampu jalur jogging sisi timur taman padam.', -6.1978, 106.7869, NULL, NULL, now() - interval '15 days'),
  ('LP-0015', 'KS-0010', '00000000-0000-4000-8000-000000000013', 'lainnya', 'Bangku pos ronda rusak (laporan uji tidak valid).', -6.1981, 106.7861, NULL, NULL, now() - interval '9 days'),
  ('LP-0016', 'KS-0011', '00000000-0000-4000-8000-000000000012', 'jalan_rusak', 'Paving blok amblas di dekat Jalan Anggrek RT 01.', -6.2008, 106.7827, 0.62, 'Kemungkinan duplikat dari KS-0001 (38 m)', now() - interval '5 hours'),
  ('LP-0017', 'KS-0012', '00000000-0000-4000-8000-000000000011', 'saluran_tersumbat', 'Penutup beton got retak dan tersumbat daun.', -6.2043, 106.7794, NULL, NULL, now() - interval '1 day'),
  ('LP-0018', 'KS-0013', '00000000-0000-4000-8000-000000000013', 'pohon_tumbang', 'Pohon akasia miring tajam ke jalan utama taman.', -6.1972, 106.7860, NULL, NULL, now() - interval '2 days'),
  ('LP-0019', 'KS-0014', '00000000-0000-4000-8000-000000000011', 'sampah_menumpuk', 'Tumpukan ranting dan sampah kebun di belakang halte.', -6.2002, 106.7834, NULL, NULL, now() - interval '4 days'),
  ('LP-0020', 'KS-0015', '00000000-0000-4000-8000-000000000012', 'fasilitas_rusak', 'Teras balai warga bocor saat hujan.', -6.1979, 106.7872, NULL, NULL, now() - interval '7 days'),
  ('LP-0021', 'KS-0016', '00000000-0000-4000-8000-000000000013', 'jalan_rusak', 'Aspal terkelupas di Jalan Anggrek Selatan.', -6.2015, 106.7818, NULL, NULL, now() - interval '18 days'),
  ('LP-0022', 'KS-0017', '00000000-0000-4000-8000-000000000011', 'lampu_mati', 'Lampu tiang dekat mushola gang padam.', -6.2047, 106.7795, NULL, NULL, now() - interval '14 days'),
  ('LP-0023', 'KS-0018', '00000000-0000-4000-8000-000000000012', 'saluran_tersumbat', 'Mulut gorong-gorong Gang Melati Blok B tertutup lumpur.', -6.2044, 106.7789, NULL, NULL, now() - interval '16 days'),
  ('LP-0024', 'KS-0019', '00000000-0000-4000-8000-000000000013', 'sampah_menumpuk', 'Bak sampah taman penuh meluber.', -6.1974, 106.7868, NULL, NULL, now() - interval '19 days'),
  ('LP-0025', 'KS-0020', '00000000-0000-4000-8000-000000000011', 'lainnya', 'Tiang papan nama gang miring.', -6.2011, 106.7829, NULL, NULL, now() - interval '12 hours'),
  ('LP-0026', 'KS-0021', '00000000-0000-4000-8000-000000000012', 'jalan_rusak', 'Jalan beton Gang Melati Selatan retak memanjang.', -6.2051, 106.7793, NULL, NULL, now() - interval '1 day'),
  ('LP-0027', 'KS-0022', '00000000-0000-4000-8000-000000000013', 'fasilitas_rusak', 'Pagar kawat lapangan futsal sobek.', -6.1977, 106.7863, NULL, NULL, now() - interval '3 days'),
  ('LP-0028', 'KS-0023', '00000000-0000-4000-8000-000000000011', 'lampu_mati', 'Kabel lampu jalan putus tertimpa ranting.', -6.2003, 106.7822, NULL, NULL, now() - interval '5 days'),
  ('LP-0029', 'KS-0024', '00000000-0000-4000-8000-000000000012', 'pohon_tumbang', 'Dahan patah menutup setengah gang.', -6.2041, 106.7785, NULL, NULL, now() - interval '13 days'),
  ('LP-0030', 'KS-0025', '00000000-0000-4000-8000-000000000013', 'saluran_tersumbat', 'Saluran taman sisi selatan meluap saat hujan.', -6.1982, 106.7866, NULL, NULL, now() - interval '4 days'),
  ('LP-0031', 'KS-0026', '00000000-0000-4000-8000-000000000011', 'sampah_menumpuk', 'Karung puing dibuang di pojok Jalan Anggrek.', -6.2014, 106.7824, NULL, NULL, now() - interval '6 hours'),
  ('LP-0032', 'KS-0027', '00000000-0000-4000-8000-000000000012', 'fasilitas_rusak', 'Engsel pintu pos kamling lepas.', -6.2048, 106.7796, NULL, NULL, now() - interval '17 days'),
  ('LP-0033', 'KS-0028', '00000000-0000-4000-8000-000000000013', 'jalan_rusak', 'Konblok terlepas di tanjakan taman.', -6.1973, 106.7870, NULL, NULL, now() - interval '20 days'),
  ('LP-0034', 'KS-0029', '00000000-0000-4000-8000-000000000011', 'lainnya', 'Pagar rumah warga miring (bukan fasum).', -6.2007, 106.7832, NULL, NULL, now() - interval '10 days'),
  ('LP-0035', 'KS-0030', '00000000-0000-4000-8000-000000000012', 'lampu_mati', 'Lampu sensor gang berkedip lalu mati.', -6.2042, 106.7787, NULL, NULL, now() - interval '1 day')
ON CONFLICT (id) DO NOTHING;

-- 5. Contoh bukti (termasuk 1 foto disembunyikan koordinator untuk demo FR-68)
INSERT INTO public.bukti (
  kasus_id, laporan_id, stage, media_kind, mime_type, storage_path,
  size_bytes, duration_seconds, exif_stripped, hidden_by_boss, hidden_reason, uploaded_by
)
VALUES
  ('KS-0001', 'LP-0001', 'laporan', 'photo', 'image/jpeg', 'laporan/seed/ks-0001-1.jpg', 245120, NULL, true, false, NULL, '00000000-0000-4000-8000-000000000011'),
  ('KS-0001', 'LP-0002', 'laporan', 'photo', 'image/jpeg', 'laporan/seed/ks-0001-2.jpg', 198440, NULL, true, true, 'Terlihat plat nomor kendaraan warga', '00000000-0000-4000-8000-000000000012'),
  ('KS-0001', NULL, 'verifikasi', 'photo', 'image/jpeg', 'verifikasi/seed/ks-0001-arrived.jpg', 180200, NULL, true, false, NULL, '00000000-0000-4000-8000-000000000002'),
  ('KS-0004', 'LP-0007', 'laporan', 'photo', 'image/png', 'laporan/seed/ks-0004-1.png', 310400, NULL, true, false, NULL, '00000000-0000-4000-8000-000000000011'),
  ('KS-0004', NULL, 'selesai', 'photo', 'image/jpeg', 'selesai/seed/ks-0004-after.jpg', 224100, NULL, true, false, NULL, '00000000-0000-4000-8000-000000000003'),
  ('KS-0006', 'LP-0010', 'laporan', 'video', 'video/mp4', 'laporan/seed/ks-0006-clip.mp4', 4200500, 14.5, false, false, NULL, '00000000-0000-4000-8000-000000000011')
ON CONFLICT (storage_path) DO NOTHING;

-- 6. Contoh verifikasi lapangan (termasuk 1 kasus gps_warning_flag = true > 100 m untuk demo FR-33)
INSERT INTO public.verifikasi (
  kasus_id, petugas_id, arrived_lat, arrived_lng, distance_meters, gps_warning_flag,
  severity, estimated_duration_hours, is_valid, rejected_reason, notes, verified_at
)
VALUES
  ('KS-0001', '00000000-0000-4000-8000-000000000002', -6.20055, 106.78254, 7.1, false, 4, 5.0, true, NULL, 'Lubang dalam dekat jalur sekolah, perlu aspal dan rambu sementara', now() - interval '3 days 10 hours'),
  ('KS-0002', '00000000-0000-4000-8000-000000000002', -6.2020, 106.7834, 126.8, true, 3, 2.5, true, NULL, 'Parkir di ujung jalan, sinyal GPS sempat bergeser', now() - interval '2 days 12 hours'),
  ('KS-0003', '00000000-0000-4000-8000-000000000002', -6.20122, 106.78202, 3.1, false, 4, 4.0, true, NULL, 'Perlu 2 petugas dan tangga pemangkasan', now() - interval '4 days 18 hours'),
  ('KS-0004', '00000000-0000-4000-8000-000000000003', -6.20451, 106.77902, 2.4, false, 3, 3.0, true, NULL, 'Saluran tersumbat sedimen padat', now() - interval '21 days 6 hours'),
  ('KS-0008', '00000000-0000-4000-8000-000000000002', -6.19752, 106.78652, 3.1, false, 3, 2.5, true, NULL, 'Rantai ayunan berkarat dan baut kendor', now() - interval '5 days 12 hours'),
  ('KS-0010', '00000000-0000-4000-8000-000000000002', -6.19811, 106.78611, 1.6, false, NULL, NULL, false, 'Tidak ditemukan kerusakan saat pengecekan lokasi', 'Sudah dicek bersama ketua RT setempat', now() - interval '8 days 18 hours'),
  ('KS-0015', '00000000-0000-4000-8000-000000000003', -6.19791, 106.78722, 2.4, false, 2, 2.0, true, NULL, 'Kebocoran di sudut seng atap balai warga', now() - interval '6 days 12 hours')
ON CONFLICT (kasus_id) DO NOTHING;

-- 7. Contoh penilaian (biaya hanya tampil untuk staf)
INSERT INTO public.penilaian (
  kasus_id, petugas_id, estimated_duration_hours, estimated_cost_idr,
  materials_needed, crew_size_needed, notes, actual_duration_hours, actual_cost_idr, assessed_at
)
VALUES
  ('KS-0003', '00000000-0000-4000-8000-000000000002', 4.0, 350000, 'Gergaji mesin, tali pengaman, tangga lipat, karung', 2, 'Butuh 2 petugas karena dekat kabel listrik', NULL, NULL, now() - interval '4 days 10 hours'),
  ('KS-0004', '00000000-0000-4000-8000-000000000003', 3.0, 200000, 'Cangkul, pengki, karung sedimen, sarung tangan', 2, 'Pembersihan menyeluruh 15 meter saluran', 3.5, 195000, now() - interval '20 days 20 hours'),
  ('KS-0008', '00000000-0000-4000-8000-000000000003', 2.5, 275000, 'Rantai galvanis 2 meter, baut M10, cat anti karat', 1, 'Penggantian rantai sisi kiri', NULL, NULL, now() - interval '5 days'),
  ('KS-0015', '00000000-0000-4000-8000-000000000003', 2.0, 180000, 'Lem anti bocor, seng tambalan, paku payung', 1, 'Tambal atap sudut kanan balai warga', NULL, NULL, now() - interval '6 days')
ON CONFLICT (kasus_id) DO NOTHING;

-- 8. Contoh jadwal perbaikan (termasuk jadwal 2 petugas untuk KS-0003)
-- Jam jadwal dihitung dalam WIB (Asia/Jakarta): date_trunc di zona UTC membuat "09.00" menjadi 16.00 WIB,
-- di luar jam kerja 08-17 (temuan uji browser).
INSERT INTO public.jadwal (id, kasus_id, scheduled_start, scheduled_end, from_ai_suggestion, approved_by, notes)
VALUES
  ('10000000-0000-4000-8000-000000000001', 'KS-0003', (date_trunc('day', (now() + interval '1 day') AT TIME ZONE 'Asia/Jakarta') + interval '9 hours') AT TIME ZONE 'Asia/Jakarta', (date_trunc('day', (now() + interval '1 day') AT TIME ZONE 'Asia/Jakarta') + interval '13 hours') AT TIME ZONE 'Asia/Jakarta', false, '00000000-0000-4000-8000-000000000001', 'Prioritas P1 pemangkasan pohon dengan 2 petugas'),
  ('10000000-0000-4000-8000-000000000002', 'KS-0015', (date_trunc('day', (now() + interval '2 days') AT TIME ZONE 'Asia/Jakarta') + interval '10 hours') AT TIME ZONE 'Asia/Jakarta', (date_trunc('day', (now() + interval '2 days') AT TIME ZONE 'Asia/Jakarta') + interval '12 hours') AT TIME ZONE 'Asia/Jakarta', false, '00000000-0000-4000-8000-000000000001', 'Perbaikan atap balai warga'),
  ('10000000-0000-4000-8000-000000000003', 'KS-0004', (date_trunc('day', (now() - interval '19 days') AT TIME ZONE 'Asia/Jakarta') + interval '8 hours') AT TIME ZONE 'Asia/Jakarta', (date_trunc('day', (now() - interval '19 days') AT TIME ZONE 'Asia/Jakarta') + interval '11 hours') AT TIME ZONE 'Asia/Jakarta', false, '00000000-0000-4000-8000-000000000001', 'Pembersihan saluran selesai'),
  ('10000000-0000-4000-8000-000000000004', 'KS-0008', (date_trunc('day', (now()) AT TIME ZONE 'Asia/Jakarta') + interval '9 hours') AT TIME ZONE 'Asia/Jakarta', (date_trunc('day', (now()) AT TIME ZONE 'Asia/Jakarta') + interval '12 hours') AT TIME ZONE 'Asia/Jakarta', false, '00000000-0000-4000-8000-000000000001', 'Perbaikan ayunan sedang dikerjakan')
ON CONFLICT (kasus_id) DO NOTHING;

INSERT INTO public.jadwal_petugas (jadwal_id, petugas_id)
VALUES
  ('10000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-000000000002'),
  ('10000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-000000000003'),
  ('10000000-0000-4000-8000-000000000002', '00000000-0000-4000-8000-000000000003'),
  ('10000000-0000-4000-8000-000000000003', '00000000-0000-4000-8000-000000000003'),
  ('10000000-0000-4000-8000-000000000004', '00000000-0000-4000-8000-000000000003')
ON CONFLICT DO NOTHING;

-- 9. Riwayat timeline status kasus (ditampilkan ke publik berdasarkan actor_role, tanpa nama staf)
INSERT INTO public.status_events (kasus_id, from_status, to_status, actor_id, actor_role, note, created_at)
VALUES
  ('KS-0001', NULL, 'DILAPORKAN', '00000000-0000-4000-8000-000000000011', 'warga', 'Laporan pertama diterima sistem', now() - interval '4 days'),
  ('KS-0001', 'DILAPORKAN', 'MENUNGGU_VERIFIKASI', '00000000-0000-4000-8000-000000000001', 'koordinator', 'Ditugaskan untuk verifikasi lapangan', now() - interval '3 days 16 hours'),
  ('KS-0001', 'MENUNGGU_VERIFIKASI', 'TERVERIFIKASI', '00000000-0000-4000-8000-000000000002', 'petugas', 'Kerusakan terkonfirmasi dengan keparahan Kritis', now() - interval '3 days 10 hours'),
  ('KS-0001', 'TERVERIFIKASI', 'DALAM_PENILAIAN', '00000000-0000-4000-8000-000000000001', 'koordinator', 'Ditugaskan untuk penyusunan estimasi biaya dan material', now() - interval '3 days 8 hours'),
  ('KS-0004', NULL, 'DILAPORKAN', '00000000-0000-4000-8000-000000000011', 'warga', 'Laporan saluran tersumbat diterima', now() - interval '22 days'),
  ('KS-0004', 'DILAPORKAN', 'MENUNGGU_VERIFIKASI', '00000000-0000-4000-8000-000000000001', 'koordinator', 'Menugaskan pengecekan got Gang Melati', now() - interval '21 days 18 hours'),
  ('KS-0004', 'MENUNGGU_VERIFIKASI', 'TERVERIFIKASI', '00000000-0000-4000-8000-000000000003', 'petugas', 'Terverifikasi tersumbat lumpur', now() - interval '21 days 6 hours'),
  ('KS-0004', 'TERVERIFIKASI', 'DALAM_PENILAIAN', '00000000-0000-4000-8000-000000000001', 'koordinator', 'Masuk tahap estimasi kebutuhan', now() - interval '21 days'),
  ('KS-0004', 'DALAM_PENILAIAN', 'DIJADWALKAN', '00000000-0000-4000-8000-000000000001', 'koordinator', 'Dijadwalkan perbaikan got pagi hari', now() - interval '20 days 12 hours'),
  ('KS-0004', 'DIJADWALKAN', 'DIKERJAKAN', '00000000-0000-4000-8000-000000000003', 'petugas', 'Pembersihan saluran dimulai', now() - interval '19 days 4 hours'),
  ('KS-0004', 'DIKERJAKAN', 'SELESAI', '00000000-0000-4000-8000-000000000003', 'petugas', 'Saluran kembali mengalir lancar dengan foto bukti sesudah', now() - interval '19 days'),
  ('KS-0006', NULL, 'DILAPORKAN', '00000000-0000-4000-8000-000000000011', 'warga', 'Laporan baru diterima sistem', now() - interval '8 hours');

-- 10. Contoh log AI (FR-66, tanpa PII/foto)
INSERT INTO public.ai_runs (feature, kasus_id, laporan_id, model, latency_ms, input_tokens, output_tokens, estimated_cost_usd, valid, used_fallback, error_code)
VALUES
  ('urgency', 'KS-0001', 'LP-0001', 'claude-opus-5-5', 1420, 680, 95, 0.003465, true, false, NULL),
  ('duplicate', 'KS-0001', 'LP-0002', 'claude-opus-5-5', 1890, 1120, 110, 0.005010, true, false, NULL),
  ('urgency', 'KS-0006', 'LP-0010', 'baseline-fallback', 2, 0, 0, 0, true, true, NULL);

-- 11. Sinkronkan sequence agar ID berikutnya tidak bertabrakan dengan data seed
SELECT setval('public.kasus_seq', 30, true);
SELECT setval('public.laporan_seq', 35, true);
