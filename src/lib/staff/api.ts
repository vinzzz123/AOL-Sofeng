import { isSupabaseConfigured } from '@/infrastructure/supabase/client';
import { mockStaffApi } from '@/lib/staff/mock-store';
import { createSupabaseStaffApi } from '@/lib/staff/supabase-staff-api';
import type { StaffApi } from '@/lib/staff/types';

/** 'api' = data nyata di Supabase; 'contoh' = data tiruan di memori, hanya saat Supabase belum dikonfigurasi. */
export type StaffApiSource = 'contoh' | 'api';

export function staffApiSource(): StaffApiSource {
  return isSupabaseConfigured() ? 'api' : 'contoh';
}

let supabaseStaffApi: StaffApi | null = null;

/** Layar staf memakai data nyata begitu Supabase dikonfigurasi; data contoh hanya untuk pratinjau tanpa database. */
export function getStaffApi(): StaffApi {
  if (staffApiSource() === 'contoh') return mockStaffApi;
  supabaseStaffApi ??= createSupabaseStaffApi();
  return supabaseStaffApi;
}
