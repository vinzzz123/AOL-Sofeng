'use server';

import { revalidatePath } from 'next/cache';
import { assessmentSchema, finishSchema, verificationSchema } from '@/lib/staff/schemas';
import { getStaffApi } from '@/lib/staff/api';
import { requireStaff } from '@/lib/staff/session';
import type { ActionResult } from '@/lib/staff/types';

const invalid = (message: string) => ({ ok: false as const, error: message });
const firstIssue = (e: { issues: { message: string }[] }) => e.issues[0]?.message ?? 'Isian tidak valid';

export async function verifyAction(args: { kasusId: string; form: unknown; arrivalToken: string | null; workerLat: number | null; workerLng: number | null }): Promise<ActionResult<{ distanceMeters: number | null; flagged: boolean }>> {
  const actor = await requireStaff(['petugas']);
  const parsed = verificationSchema.safeParse(args.form);
  if (!parsed.success) return invalid(firstIssue(parsed.error));
  const v = parsed.data;
  const result = await getStaffApi().submitVerification(actor, {
    kasusId: args.kasusId,
    isValid: v.decision === 'valid',
    severity: v.severity as 1 | 2 | 3 | 4 | undefined,
    estimatedDurationHours: v.estimatedDurationHours,
    notes: v.notes,
    rejectedReason: v.rejectedReason,
    arrivalToken: args.arrivalToken,
    workerLat: args.workerLat,
    workerLng: args.workerLng,
  });
  if (result.ok) revalidatePath('/tugas');
  return result;
}

export async function assessAction(args: { kasusId: string; form: unknown }): Promise<ActionResult> {
  const actor = await requireStaff(['petugas']);
  const parsed = assessmentSchema.safeParse(args.form);
  if (!parsed.success) return invalid(firstIssue(parsed.error));
  const v = parsed.data;
  const result = await getStaffApi().submitAssessment(actor, { kasusId: args.kasusId, ...v, crewSizeNeeded: v.crewSizeNeeded as 1 | 2 });
  if (result.ok) revalidatePath('/tugas');
  return result;
}

export async function startRepairAction(kasusId: string): Promise<ActionResult> {
  const actor = await requireStaff(['petugas']);
  const result = await getStaffApi().startRepair(actor, kasusId);
  if (result.ok) revalidatePath('/tugas');
  return result;
}

export async function finishRepairAction(args: { kasusId: string; form: unknown; afterToken: string | null }): Promise<ActionResult> {
  const actor = await requireStaff(['petugas']);
  const parsed = finishSchema.safeParse(args.form);
  if (!parsed.success) return invalid(firstIssue(parsed.error));
  const result = await getStaffApi().finishRepair(actor, { kasusId: args.kasusId, afterToken: args.afterToken, ...parsed.data });
  if (result.ok) revalidatePath('/tugas');
  return result;
}
