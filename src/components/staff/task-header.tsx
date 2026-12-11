import { ArrowLeft } from 'lucide-react';
import Link from 'next/link';
import { StatusBadge } from '@/components/status-badge';
import { DAMAGE_TYPE_LABELS } from '@/config/constants';
import type { StaffTask } from '@/lib/staff/types';

/** Kepala halaman tugas (P03-P05): tautan kembali, "Verifikasi KS-xxxx", judul kasus, lokasi. */
export function TaskHeader({ task, title }: { task: StaffTask; title: string }) {
  return (
    <div className="mb-4 flex flex-col gap-1 md:mb-5">
      <Link href="/tugas" className="-ml-1 inline-flex h-11 w-fit items-center gap-1.5 text-[15px] font-semibold text-brand">
        <ArrowLeft aria-hidden className="size-4" /> Tugas Saya
      </Link>
      <div className="flex flex-wrap items-center gap-2 text-[13px] font-medium text-muted">
        <span>
          {title} {task.kasusId}
        </span>
        <StatusBadge status={task.status} />
      </div>
      <h1 className="font-heading text-2xl font-extrabold leading-tight text-forest md:text-[30px]">{DAMAGE_TYPE_LABELS[task.damageType]}</h1>
      <p className="text-sm md:text-[15px]">Titik laporan: {task.addressHint ?? 'Lokasi belum dirinci'}</p>
    </div>
  );
}
