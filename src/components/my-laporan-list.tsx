import Link from 'next/link';
import { StatusBadge } from '@/components/status-badge';
import { Card } from '@/components/ui/card';
import { DAMAGE_TYPE_LABELS } from '@/config/constants';
import type { MyLaporanItem } from '@/domain/types';
import { formatDateId } from '@/lib/labels';

const mergedNote = (item: MyLaporanItem) => (item.wasMerged ? `Digabung dengan ${Math.max(0, item.distinctReporters - 1)} laporan lain` : null);
const KasusLink = ({ id }: { id: string }) => (
  <Link href={`/laporan/${id}`} className="font-semibold text-brand underline-offset-2 hover:underline">
    {id}
  </Link>
);

export function MyLaporanList({ items }: { items: MyLaporanItem[] }) {
  return (
    <>
      <Card className="hidden overflow-hidden p-0 md:block">
        <table className="w-full text-left text-sm">
          <caption className="sr-only">Daftar laporan saya</caption>
          <thead className="text-muted">
            <tr className="border-b border-line">
              {['ID laporan', 'Kerusakan', 'Kasus', 'Status', 'Dikirim'].map((h) => (
                <th key={h} scope="col" className="px-5 py-4 font-semibold">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {items.map((item) => (
              <tr key={item.laporanId} className="border-t border-line align-top first:border-t-0">
                <th scope="row" className="px-5 py-4 font-bold text-forest">
                  {item.laporanId}
                </th>
                <td className="px-5 py-4">
                  <p className="font-medium">{DAMAGE_TYPE_LABELS[item.damageType]}</p>
                  <p className="line-clamp-1 text-muted">{item.description}</p>
                  {mergedNote(item) && <p className="mt-0.5 text-xs text-muted">{mergedNote(item)}</p>}
                </td>
                <td className="px-5 py-4">
                  <KasusLink id={item.kasusId} />
                </td>
                <td className="px-5 py-4">
                  <StatusBadge status={item.kasusStatus} />
                </td>
                <td className="px-5 py-4 text-muted">{formatDateId(item.createdAt)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>

      <ul className="space-y-3 md:hidden">
        {items.map((item) => (
          <li key={item.laporanId}>
            <Card>
              <div className="flex items-center justify-between">
                <strong className="text-forest">{item.laporanId}</strong>
                <span className="text-sm text-muted">{formatDateId(item.createdAt)}</span>
              </div>
              <h3 className="mt-1 font-heading text-base font-semibold">{DAMAGE_TYPE_LABELS[item.damageType]}</h3>
              <p className="text-sm text-muted">
                Kasus <KasusLink id={item.kasusId} />
              </p>
              {mergedNote(item) && <p className="text-sm text-muted">{mergedNote(item)}</p>}
              <div className="mt-2.5">
                <StatusBadge status={item.kasusStatus} />
              </div>
            </Card>
          </li>
        ))}
      </ul>
    </>
  );
}
