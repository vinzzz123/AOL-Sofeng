'use server';

import { revalidatePath } from 'next/cache';
import { isValidDateKey, jakartaDate } from '@/lib/staff/schedule';
import { assignmentSchema, correctionSchema } from '@/lib/staff/schemas';
import { getStaffApi } from '@/lib/staff/api';
import { requireStaff } from '@/lib/staff/session';
import type { ActionResult } from '@/lib/staff/types';

const fail = (message: string) => ({ ok: false as const, error: message });
const firstIssue = (e: { issues: { message: string }[] }) => e.issues[0]?.message ?? 'Isian tidak valid';
const done = () => {
  revalidatePath('/antrian');
  revalidatePath('/kalender');
  revalidatePath('/kasus', 'layout');
};

export async function assignAction(args: { kasusId: string; form: unknown }): Promise<ActionResult> {
  const actor = await requireStaff(['koordinator']);
  const parsed = assignmentSchema.safeParse(args.form);
  if (!parsed.success) return fail(firstIssue(parsed.error));
  const { workerId, note } = parsed.data;
  const result = await getStaffApi().assignTask(actor, { kasusId: args.kasusId, workerIds: [workerId], note });
  if (result.ok) done();
  return result;
}

export async function scheduleAction(args: { kasusId: string; dateKey: string; startHour: number; workerIds: string[] }): Promise<ActionResult> {
  const actor = await requireStaff(['koordinator']);
  if (!isValidDateKey(args.dateKey) || !Number.isFinite(args.startHour) || !Array.isArray(args.workerIds)) return fail('Tanggal, jam, atau petugas tidak valid');
  const result = await getStaffApi().scheduleKasus(actor, { kasusId: args.kasusId, startIso: jakartaDate(args.dateKey, args.startHour).toISOString(), workerIds: args.workerIds });
  if (result.ok) done();
  return result;
}

export async function correctAction(args: { kasusId: string; form: unknown }): Promise<ActionResult> {
  const actor = await requireStaff(['koordinator']);
  const parsed = correctionSchema.safeParse(args.form);
  if (!parsed.success) return fail(firstIssue(parsed.error));
  const { priority, status, reason } = parsed.data;
  const api = getStaffApi();
  let statusChanged = false;
  if (status) {
    const r = await api.changeStatus(actor, { kasusId: args.kasusId, to: status, reason });
    if (!r.ok) return r;
    statusChanged = true;
  }
  if (priority) {
    const r = await api.overridePriority(actor, { kasusId: args.kasusId, label: priority, reason });
    if (!r.ok) {
      if (statusChanged) {
        done();
        return fail(`Status sudah diubah, tetapi prioritas gagal diperbarui: ${r.error}`);
      }
      return r;
    }
  }
  done();
  return { ok: true, data: undefined };
}

export async function splitAction(args: { kasusId: string; laporanId: string; reason: string }): Promise<ActionResult<{ newKasusId: string }>> {
  const actor = await requireStaff(['koordinator']);
  // Hanya kolom yang dikenal yang diteruskan; argumen server action berasal dari browser.
  const result = await getStaffApi().splitLaporan(actor, { kasusId: String(args.kasusId), laporanId: String(args.laporanId), reason: String(args.reason) });
  if (result.ok) done();
  return result;
}

export async function hideEvidenceAction(args: { kasusId: string; evidenceId: string; hidden: boolean }): Promise<ActionResult> {
  const actor = await requireStaff(['koordinator']);
  const result = await getStaffApi().setEvidenceHidden(actor, { kasusId: String(args.kasusId), evidenceId: String(args.evidenceId), hidden: args.hidden === true });
  if (result.ok) done();
  return result;
}

export async function mergeDuplicateAction(args: { kasusId: string; reason: string }): Promise<ActionResult<{ targetKasusId: string }>> {
  const actor = await requireStaff(['koordinator']);
  const result = await getStaffApi().mergeDuplicate(actor, { kasusId: String(args.kasusId), reason: String(args.reason) });
  if (result.ok) done();
  return result;
}

export async function dismissDuplicateAction(args: { kasusId: string; reason: string }): Promise<ActionResult> {
  const actor = await requireStaff(['koordinator']);
  const result = await getStaffApi().dismissDuplicate(actor, { kasusId: String(args.kasusId), reason: String(args.reason) });
  if (result.ok) done();
  return result;
}
