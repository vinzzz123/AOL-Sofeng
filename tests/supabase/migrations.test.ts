import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const ROOT = process.cwd();
const schemaSql = fs.readFileSync(
  path.join(ROOT, 'supabase/migrations/20261211000001_initial_schema.sql'),
  'utf8',
);
const rlsSql = fs.readFileSync(
  path.join(ROOT, 'supabase/migrations/20261211000002_functions_and_rls.sql'),
  'utf8',
);
const seedSql = fs.readFileSync(path.join(ROOT, 'supabase/seed.sql'), 'utf8');

describe('Supabase Migrations & Seed Sanity', () => {
  const requiredTables = [
    'users',
    'kasus',
    'laporan',
    'bukti',
    'verifikasi',
    'penilaian',
    'jadwal',
    'jadwal_petugas',
    'status_events',
    'ai_runs',
    'rate_limit_events',
  ];

  it('memuat ekstensi PostGIS & pgcrypto, seluruh 11 tabel inti, dan generator ID aman >= 10000', () => {
    expect(schemaSql).toContain('CREATE EXTENSION IF NOT EXISTS pgcrypto;');
    expect(schemaSql).toContain('CREATE EXTENSION IF NOT EXISTS postgis;');
    expect(schemaSql).toContain('SET search_path = public, extensions;');
    expect(schemaSql).toContain('SET search_path = public, extensions\nAS $$');

    for (const table of requiredTables) {
      expect(schemaSql).toContain(`CREATE TABLE IF NOT EXISTS public.${table}`);
    }

    expect(schemaSql).toContain('CREATE OR REPLACE FUNCTION public.generate_kasus_id()');
    expect(schemaSql).toContain('CREATE OR REPLACE FUNCTION public.generate_laporan_id()');
    expect(schemaSql).toContain('IF v_seq < 10000 THEN');
    expect(schemaSql).toContain('USING GIST (location)');
  });

  it('mendefinisikan fungsi PostGIS, merge/split, manual lock FR-65, RLS di semua tabel, dan view publik bebas PII', () => {
    expect(rlsSql).toContain('CREATE OR REPLACE FUNCTION public.find_active_kasus_near');
    expect(rlsSql).toContain('ST_DWithin(k.location, t.point, p_radius_m)');
    expect(rlsSql).toContain('CREATE OR REPLACE FUNCTION public.link_laporan_to_kasus');
    expect(rlsSql).toContain('CREATE OR REPLACE FUNCTION public.unlink_laporan_from_kasus');
    expect(rlsSql).toContain('CREATE OR REPLACE FUNCTION public.set_kasus_priority');
    expect(rlsSql).toContain('locked_by_manual_override');
    expect(rlsSql).toContain("COALESCE(auth.role(), '') = 'anon'");
    expect(rlsSql).toContain('REVOKE ALL ON FUNCTION public.link_laporan_to_kasus');
    expect(rlsSql).toContain('REVOKE ALL ON FUNCTION public.set_kasus_priority');
    expect(rlsSql).toContain('REVOKE ALL ON FUNCTION public.recount_kasus_reporters');
    expect(rlsSql).toContain('SET search_path = public, extensions');

    for (const table of requiredTables) {
      expect(rlsSql).toContain(`ALTER TABLE public.${table} ENABLE ROW LEVEL SECURITY;`);
    }

    const viewBlock = rlsSql.slice(rlsSql.indexOf('CREATE OR REPLACE VIEW public.public_kasus_summary'));
    expect(viewBlock).toContain('WHERE NOT b.hidden_by_boss');
    expect(viewBlock).not.toContain('u.phone');
    expect(viewBlock).not.toContain('u.email');
    expect(viewBlock).not.toContain('arrived_lat');
    expect(viewBlock).not.toContain('estimated_cost_idr');
  });

  it('seed.sql ditandai sebagai data contoh, menyertakan 30 kasus, dan menyinkronkan sequence ID', () => {
    expect(seedSql).toContain('marked as examples');
    expect(seedSql).toContain('INSERT INTO auth.identities');
    expect(seedSql).toContain("'KS-0001'");
    expect(seedSql).toContain("'KS-0030'");
    expect(seedSql).toContain("'LP-0035'");
    expect(seedSql).toContain("SELECT setval('public.kasus_seq', 30, true);");
    expect(seedSql).toContain("SELECT setval('public.laporan_seq', 35, true);");
  });
});
