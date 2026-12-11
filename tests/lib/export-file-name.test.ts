import { describe, expect, it } from 'vitest';
import { exportFileName } from '@/lib/export-file-name';

describe('Nama file ekspor', () => {
  it('selalu Export-<isi>-<periode>.<ekstensi>', () => {
    expect(exportFileName('AkurasiAI', '2026-12-12', 'json')).toBe('Export-AkurasiAI-2026-12-12.json');
    expect(exportFileName('Jadwal Perbaikan', '2026-12-14', '.xlsx')).toBe('Export-JadwalPerbaikan-2026-12-14.xlsx');
    expect(exportFileName('Data/../Panen', '2026/10', 'csv')).toBe('Export-DataPanen-2026-10.csv');
  });
});
