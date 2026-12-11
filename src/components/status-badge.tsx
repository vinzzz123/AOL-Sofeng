import { Badge } from '@/components/ui/badge';
import type { KasusStatus, PriorityLabel } from '@/domain/types';
import { PRIORITY_META, STATUS_META } from '@/lib/labels';

export function StatusBadge({ status }: { status: KasusStatus }) {
  const meta = STATUS_META[status];
  return <Badge tone={meta.tone}>{meta.label}</Badge>;
}

export function PriorityBadge({ priority }: { priority: PriorityLabel }) {
  const meta = PRIORITY_META[priority];
  return <Badge tone={meta.tone}>{meta.label}</Badge>;
}
