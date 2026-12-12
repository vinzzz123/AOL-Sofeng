'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { scheduleAction } from '@/app/(staf)/koordinator/actions';
import { Button } from '@/components/ui/button';
import { Select } from '@/components/ui/select';
import { validStartHours } from '@/domain/schedule';
import type { PendingSchedule } from '@/lib/staff/types';

const hourLabel = (h: number) => `${String(h).padStart(2, '0')}.00`;

export function ScheduleForm({ item, dateKey, workers }: { item: PendingSchedule; dateKey: string; workers: { id: string; name: string }[] }) {
  const router = useRouter();
  // Hanya jam mulai yang membuat pekerjaan selesai sebelum jam kerja berakhir.
  const hours = validStartHours(item.durationHours);
  const [hour, setHour] = useState(String(hours[0] ?? ''));
  const [crew, setCrew] = useState<string[]>(workers.slice(0, item.crewSize).map((w) => w.id));
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const id = `jadwal-${item.kasusId}`;
  const enoughWorkers = workers.length >= item.crewSize;

  function pick(slot: number, workerId: string) {
    setCrew((current) => current.map((w, i) => (i === slot ? workerId : w)));
  }

  async function submit() {
    setError(null);
    if (new Set(crew).size !== item.crewSize) return setError('Pilih petugas yang berbeda');
    setBusy(true);
    const result = await scheduleAction({ kasusId: item.kasusId, dateKey, startHour: Number(hour), workerIds: crew });
    setBusy(false);
    if (!result.ok) return setError(result.error);
    router.refresh();
  }

  if (hours.length === 0) {
    return (
      <p role="alert" className="mt-3 text-sm font-medium text-danger-ink">
        Durasi {item.durationHours} jam melebihi satu hari kerja; minta penilaian ulang agar pekerjaan dibagi.
      </p>
    );
  }

  return (
    <div className="mt-3 space-y-3">
      <div>
        <label htmlFor={`${id}-jam`} className="mb-1.5 block text-sm font-medium">
          Mulai pukul
        </label>
        <Select id={`${id}-jam`} value={hour} onChange={(e) => setHour(e.target.value)}>
          {hours.map((h) => (
            <option key={h} value={h}>
              {hourLabel(h)}
            </option>
          ))}
        </Select>
      </div>
      {crew.map((workerId, slot) => (
        <div key={slot}>
          <label htmlFor={`${id}-petugas-${slot}`} className="mb-1.5 block text-sm font-medium">
            {item.crewSize === 2 ? `Petugas ${slot + 1}` : 'Petugas'}
          </label>
          <Select id={`${id}-petugas-${slot}`} value={workerId} onChange={(e) => pick(slot, e.target.value)}>
            {workers.map((w) => (
              <option key={w.id} value={w.id}>
                {w.name}
              </option>
            ))}
          </Select>
        </div>
      ))}
      {!enoughWorkers && (
        <p role="alert" className="text-sm font-medium text-danger-ink">
          Pekerjaan ini butuh {item.crewSize} petugas aktif.
        </p>
      )}
      {error && (
        <p role="alert" className="text-sm font-medium text-danger-ink">
          {error}
        </p>
      )}
      <Button type="button" size="sm" onClick={submit} disabled={busy || !enoughWorkers}>
        {busy ? 'Menjadwalkan…' : 'Jadwalkan'}
      </Button>
    </div>
  );
}
