import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { createClient } from '@supabase/supabase-js';

function loadEnvFile(filePath) {
  if (!existsSync(filePath)) return;
  const raw = readFileSync(filePath, 'utf8');
  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eqIdx = trimmed.indexOf('=');
    if (eqIdx <= 0) continue;
    const key = trimmed.slice(0, eqIdx).trim();
    let value = trimmed.slice(eqIdx + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    if (!process.env[key]) {
      process.env[key] = value;
    }
  }
}

function fail(message) {
  console.error(`[GAGAL] ${message}`);
  process.exitCode = 1;
}

function ok(message) {
  console.log(`[OK] ${message}`);
}

async function main() {
  const cwd = process.cwd();
  loadEnvFile(path.join(cwd, '.env.local'));
  loadEnvFile(path.join(cwd, '.env'));

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!url || !anonKey || !serviceRoleKey) {
    fail(
      'Variabel NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY, dan SUPABASE_SERVICE_ROLE_KEY wajib diisi di .env.local',
    );
    return;
  }

  ok(`Konfigurasi env terbaca untuk host ${url}`);

  const admin = createClient(url, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
  const anon = createClient(url, anonKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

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
    'ai_corrections',
    'rate_limit_events',
  ];

  for (const table of requiredTables) {
    const { count, error } = await admin
      .from(table)
      .select('*', { head: true, count: 'exact' });
    if (error) {
      fail(`Tabel ${table} gagal diakses via service_role: ${error.message}`);
    } else {
      ok(`Tabel ${table} tersedia (${count ?? 0} baris)`);
    }
  }

  const publicViews = ['public_kasus_summary', 'public_laporan_summary'];
  for (const viewName of publicViews) {
    const { data, error } = await anon.from(viewName).select('*').limit(3);
    if (error) {
      fail(`View publik ${viewName} gagal dibaca sebagai anon: ${error.message}`);
    } else {
      ok(`View publik ${viewName} terbaca sebagai anon (${data?.length ?? 0} sampel)`);
      if (viewName === 'public_laporan_summary') {
        const leakedName = (data ?? []).find((row) => row.reporter_name !== 'Warga');
        if (leakedName) {
          fail(
            `PRIVASI: public_laporan_summary masih menampilkan nama selain "Warga" (pastikan migrasi 20261212000003 sudah dijalankan)`,
          );
        }
      }
    }
  }

  const { data: nearData, error: nearErr } = await admin.rpc('find_active_kasus_near', {
    p_lat: -6.2036,
    p_lng: 106.7805,
    p_radius_m: 1000,
    p_damage_types: null,
    p_limit: 5,
  });
  if (nearErr) {
    fail(`Fungsi PostGIS find_active_kasus_near gagal: ${nearErr.message}`);
  } else {
    ok(`Fungsi PostGIS find_active_kasus_near aktif (${nearData?.length ?? 0} kandidat)`);
  }

  const { data: costData, error: costErr } = await admin.rpc('sum_ai_cost_since', {
    p_since: new Date(0).toISOString(),
  });
  if (costErr) {
    fail(`Fungsi sum_ai_cost_since gagal: ${costErr.message}`);
  } else {
    ok(`Fungsi sum_ai_cost_since aktif (total tercatat: ${costData ?? 0} USD)`);
  }

  // Cek RLS dan pembatasan RPC bagi klien anonim
  const { data: anonUsers, error: anonUsersErr } = await anon.from('users').select('id, phone').limit(1);
  if (!anonUsersErr && anonUsers && anonUsers.length > 0) {
    fail('KEAMANAN: anon bisa membaca data dari public.users');
  } else {
    ok('RLS public.users aman terhadap akses anon');
  }

  const blockedRpcCalls = [
    {
      name: 'set_kasus_priority',
      call: anon.rpc('set_kasus_priority', {
        p_kasus_id: 'KS-0001',
        p_score: 99,
        p_label: 'P1',
        p_reason: 'uji anon',
        p_source: 'manual',
      }),
    },
    {
      name: 'staff_assign',
      call: anon.rpc('staff_assign', {
        p_kasus_id: 'KS-0001',
        p_expected_status: 'DILAPORKAN',
        p_kind: 'verifikasi',
        p_petugas_id: '00000000-0000-4000-8000-000000000002',
        p_actor_id: '00000000-0000-4000-8000-000000000001',
        p_note: 'uji anon',
      }),
    },
    {
      name: 'sum_ai_cost_since',
      call: anon.rpc('sum_ai_cost_since', { p_since: new Date(0).toISOString() }),
    },
  ];

  for (const item of blockedRpcCalls) {
    const { error } = await item.call;
    const isPermissionDenied = Boolean(
      error &&
        (error.code === '42501' || /permission denied|akses anonim ditolak/i.test(error.message)),
    );
    if (!error) {
      fail(`KEAMANAN: RPC ${item.name} seharusnya menolak anon tetapi berhasil`);
    } else if (!isPermissionDenied) {
      fail(
        `RPC ${item.name} gagal bukan karena penolakan izin (${error.code ?? 'no-code'}: ${error.message}); pastikan semua migrasi sudah dijalankan`,
      );
    } else {
      ok(`RPC ${item.name} menolak anon (${error.message})`);
    }
  }

  // Pastikan fungsi patch staff_workflow_fixes (20261212000004) dan audit_fixes (20261212000005) terpasang
  const { error: roleGuardErr } = await admin.rpc('staff_assign', {
    p_kasus_id: 'KS-0001',
    p_expected_status: 'DILAPORKAN',
    p_kind: 'verifikasi',
    p_petugas_id: '00000000-0000-4000-8000-000000000002',
    p_actor_id: '00000000-0000-4000-8000-000000000099',
    p_note: 'cek db-check',
  });
  if (!roleGuardErr || !roleGuardErr.message.includes('FORBIDDEN')) {
    fail(
      `Fungsi staff_assign belum menegakkan cek aktor koordinator (pastikan migrasi 20261212000004 sudah dijalankan): ${roleGuardErr?.message ?? 'tidak error'}`,
    );
  } else {
    ok('Guard peran koordinator pada staff_assign aktif (FORBIDDEN)');
  }

  const [{ data: koorRow }, { data: openKasus }] = await Promise.all([
    admin.from('users').select('id').eq('role', 'koordinator').eq('is_active', true).limit(1).maybeSingle(),
    admin.from('kasus').select('id, status').eq('status', 'DILAPORKAN').limit(1).maybeSingle(),
  ]);
  if (koorRow?.id && openKasus?.id) {
    const { error: prereqErr } = await admin.rpc('staff_change_status', {
      p_kasus_id: openKasus.id,
      p_expected_status: 'DILAPORKAN',
      p_to_status: 'DIJADWALKAN',
      p_actor_id: koorRow.id,
      p_reason: 'cek prasyarat db-check',
    });
    if (!prereqErr || !prereqErr.message.includes('PREREQUISITE_MISSING')) {
      fail(
        `Fungsi staff_change_status belum menegakkan prasyarat jadwal (pastikan migrasi 20261212000005 sudah dijalankan): ${prereqErr?.message ?? 'tidak error'}`,
      );
    } else {
      ok('Guard prasyarat staff_change_status aktif (PREREQUISITE_MISSING)');
    }
  }

  const { data: buckets, error: bucketErr } = await admin.storage.listBuckets();
  if (bucketErr) {
    fail(`Storage listBuckets gagal: ${bucketErr.message}`);
  } else {
    const names = new Set((buckets ?? []).map((b) => b.name));
    for (const required of ['laporan-staging', 'laporan-media']) {
      if (!names.has(required)) {
        fail(`Bucket Storage ${required} tidak ditemukan`);
      } else {
        ok(`Bucket Storage ${required} tersedia`);
      }
    }
  }

  if (process.exitCode && process.exitCode !== 0) {
    console.error('\nPemeriksaan koneksi Supabase menemukan kegagalan.');
  } else {
    console.log('\nSeluruh pemeriksaan koneksi, PostGIS, RLS, dan Storage Supabase lulus.');
  }
}

main().catch((err) => {
  fail(err instanceof Error ? err.message : String(err));
});
