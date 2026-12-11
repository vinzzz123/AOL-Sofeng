'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { scheduleAction } from '@/app/(staf)/koordinator/actions';
import { Button } from '@/components/ui/button';
import { Select } from '@/components/ui/select';
import { WORKING_HOURS } from '@/config/constants';
import type { PendingSchedule } from '@/lib/staff/types';

const HOURS = Array.from({ length: WORKING_HOURS.endHour - WORKING_HOURS.startHour }, (_, i) => WORKING_HOURS.startHour + i);

export function ScheduleForm({ item, dateKey, workers }: { item: PendingSchedule; dateKey: string; workers: { id: string; name: string }[] }) {
  const router = useRouter();
  const [hour, setHour] = useState(String(WORKING_HOURS.startHour));
  const [workerId, setWorkerId] = useState(workers[0]?.id ?? '');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const id = `jadwal-${item.kasusId}`;

  async function submit() {
    setError(null);
    setBusy(true);
    const result = await scheduleAction({ kasusId: item.kasusId, dateKey, startHour: Number(hour), workerIds: item.crewSize === 2 ? workers.map((w) => w.id) : [workerId] });
    setBusy(false);
    if (!result.ok) return setError(result.error);
    router.refresh();
  }

  return (
    <div className="mt-3 space-y-3">
      <div>
        <label htmlFor={`${id}-jam`} className="mb-1.5 block text-sm font-medium">
          Mulai pukul
        </label>
        <Select id={`${id}-jam`} value={hour} onChange={(e) => setHour(e.target.value)}>
          {HOURS.map((h) => (
            <option key={h} value={h}>
              {String(h).padStart(2, '0')}.00
            </option>
          ))}
        </Select>
      </div>
      {item.crewSize === 1 && (
        <div>
          <label htmlFor={`${id}-petugas`} className="mb-1.5 block text-sm font-medium">
            Petugas
          </label>
          <Select id={`${id}-petugas`} value={workerId} onChange={(e) => setWorkerId(e.target.value)}>
            {workers.map((w) => (
              <option key={w.id} value={w.id}>
                {w.name}
              </option>
            ))}
          </Select>
        </div>
      )}
      {error && (
        <p role="alert" className="text-sm font-medium text-danger-ink">
          {error}
        </p>
      )}
      <Button type="button" size="sm" onClick={submit} disabled={busy}>
        {busy ? 'Menjadwalkan…' : 'Jadwalkan'}
      </Button>
    </div>
  );
}
