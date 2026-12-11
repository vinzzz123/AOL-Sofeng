import { mockStaffApi } from '@/lib/staff/mock-store';
import type { StaffApi } from '@/lib/staff/types';

/** 'contoh' = data tiruan di memori server; ubah ke 'api' saat endpoint staf sudah ada. */
export const STAFF_API_SOURCE: 'contoh' | 'api' = 'contoh';
export const staffApi: StaffApi = mockStaffApi;
