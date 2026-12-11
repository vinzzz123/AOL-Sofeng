'use server';

import { revalidatePath } from 'next/cache';
import { jakartaDate } from '@/lib/staff/schedule';
import { assignmentSchema, correctionSchema } from '@/lib/staff/schemas';
import { staffApi } from '@/lib/staff/api';
import { requireStaff } from '@/lib/staff/session';
import type { ActionResult } from '@/lib/staff/types';

const fail = (message: string) => ({ ok: false as const, error: message });
const firstIssue = (e: { issues: { message: string }[] }) => e.issues[0]?.message ?? 'Isian tidak valid';
const done = () => {
  revalidatePath('/antrian');
  revalidatePath('/kalender');
  revalidatePath('/kasus', 'layout');
};

export async function assignAction(args: { kasusId: string; form: unknown; allWorkerIds: string[] }): Promise<ActionResult> {
  const actor = await requireStaff(['koordinator']);
  const parsed = assignmentSchema.safeParse(args.form);
  if (!parsed.success) return fail(firstIssue(parsed.error));
  const { workerCount, workerId, note } = parsed.data;
  const workerIds = workerCount === 2 ? args.allWorkerIds : workerId ? [workerId] : [];
  const result = await staffApi.assignTask(actor, { kasusId: args.kasusId, workerIds, note });
  if (result.ok) done();
  return result;
}

export async function scheduleAction(args: { kasusId: string; dateKey: string; startHour: number; workerIds: string[] }): Promise<ActionResult> {
  const actor = await requireStaff(['koordinator']);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(args.dateKey) || !Number.isFinite(args.startHour)) return fail('Tanggal atau jam tidak valid');
  const result = await staffApi.scheduleKasus(actor, { kasusId: args.kasusId, startIso: jakartaDate(args.dateKey, args.startHour).toISOString(), workerIds: args.workerIds });
  if (result.ok) done();
  return result;
}

export async function correctAction(args: { kasusId: string; form: unknown }): Promise<ActionResult> {
  const actor = await requireStaff(['koordinator']);
  const parsed = correctionSchema.safeParse(args.form);
  if (!parsed.success) return fail(firstIssue(parsed.error));
  const { priority, status, reason } = parsed.data;
  if (priority) {
    const r = await staffApi.overridePriority(actor, { kasusId: args.kasusId, label: priority, reason });
    if (!r.ok) return r;
  }
  if (status) {
    const r = await staffApi.changeStatus(actor, { kasusId: args.kasusId, to: status, reason });
    if (!r.ok) return r;
  }
  done();
  return { ok: true, data: undefined };
}

export async function splitAction(args: { kasusId: string; laporanId: string; reason: string }): Promise<ActionResult<{ newKasusId: string }>> {
  const actor = await requireStaff(['koordinator']);
  const result = await staffApi.splitLaporan(actor, args);
  if (result.ok) done();
  return result;
}

export async function hideEvidenceAction(args: { kasusId: string; evidenceId: string; hidden: boolean }): Promise<ActionResult> {
  const actor = await requireStaff(['koordinator']);
  const result = await staffApi.setEvidenceHidden(actor, args);
  if (result.ok) done();
  return result;
}
