// [C05] Lihat docs/peta-desain-warga.md
import { Card } from '@/components/ui/card';
import type { KasusStatus, PublicStatusEvent } from '@/domain/types';
import { ACTOR_LABELS, STATUS_META, formatDateTimeId } from '@/lib/labels';
import { buildTimeline } from '@/lib/timeline';
import { cn } from '@/lib/utils';

/** Perjalanan kasus: waktu dan peran pelaksana, tanpa nama petugas (privasi). */
export function StatusTimeline({ events, current }: { events: PublicStatusEvent[]; current: KasusStatus }) {
  const steps = buildTimeline(events, current);
  const lastDone = steps.filter((s) => s.done).length - 1;
  return (
    <Card className="rounded-2xl p-4 shadow-none md:p-5">
      <h2 className="mb-4 font-heading text-[17px] font-bold md:text-lg">Status laporan</h2>
      <ol>
        {steps.map((step, i) => {
          const now = i === lastDone && step.status !== 'SELESAI';
          const last = i === steps.length - 1;
          return (
            <li key={`${step.status}-${i}`} className="flex gap-3.5" aria-current={i === lastDone ? 'step' : undefined}>
              <div className="flex flex-col items-center">
                <span
                  aria-hidden
                  className={cn('flex size-[22px] shrink-0 items-center justify-center rounded-full text-xs font-bold', step.done && !now && 'bg-done text-white', now && 'border-[5px] border-progress bg-white', !step.done && 'border-2 border-[#b9c8c2] bg-white')}
                >
                  {step.done && !now ? '✓' : ''}
                </span>
                {!last && <span aria-hidden className={cn('min-h-5 w-0.5 flex-1', step.done && !now ? 'bg-done' : 'bg-line')} />}
              </div>
              <div className="pb-[18px]">
                <p className={cn('text-[15px] font-semibold', step.done ? 'text-forest' : 'text-muted')}>{STATUS_META[step.status].label}</p>
                {step.event ? (
                  <>
                    <p className="text-[13px] text-muted">
                      {formatDateTimeId(step.event.createdAt)} · {ACTOR_LABELS[step.event.actorRole]}
                    </p>
                    {step.event.note && <p className="text-sm">{step.event.note}</p>}
                  </>
                ) : (
                  <p className="text-[13px] text-muted">Belum terjadi</p>
                )}
              </div>
            </li>
          );
        })}
      </ol>
    </Card>
  );
}
