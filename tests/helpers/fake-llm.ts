import type { StructuredLlm, StructuredRequest, StructuredResponse } from '@/infrastructure/ai/llm-client';
import type { SpendingGuard } from '@/infrastructure/ai/spending-guard';
import type { EvidenceImageSource } from '@/infrastructure/ai/evidence-images';
import type { User, UserRole } from '@/domain/types';

export type FakeReply = Partial<StructuredResponse> | Error;

/** Model tiruan: memutar jawaban yang sudah ditulis (termasuk jawaban rusak dan jahat) dan mencatat permintaan. */
export class FakeLlm implements StructuredLlm {
  readonly model = 'claude-opus-5-5';
  readonly calls: StructuredRequest[] = [];

  constructor(private readonly replies: FakeReply[]) {}

  async generate(request: StructuredRequest): Promise<StructuredResponse> {
    this.calls.push(request);
    const next = this.replies.shift();
    if (next === undefined) throw new Error('FakeLlm: tidak ada jawaban tersisa');
    if (next instanceof Error) throw next;
    return {
      rawText: null,
      stopReason: 'end_turn',
      model: this.model,
      inputTokens: 1000,
      outputTokens: 200,
      latencyMs: 5,
      ...next,
    };
  }
}

export const json = (value: unknown): Partial<StructuredResponse> => ({ rawText: JSON.stringify(value) });

export const ALWAYS_WITHIN_BUDGET: SpendingGuard = { isWithinBudget: async () => true };
export const BUDGET_EXHAUSTED: SpendingGuard = { isWithinBudget: async () => false };

/** Foto tiruan: setiap path menjadi URL palsu agar uji bisa menghitung gambar yang dikirim. */
export const FAKE_IMAGES: EvidenceImageSource = {
  async imagesFor(paths) {
    return paths.map((p) => ({ url: `https://storage.test/${p}` }));
  },
};

export function textOf(request: StructuredRequest): string {
  return request.content.flatMap((part) => (part.type === 'text' ? [part.text] : [])).join('\n');
}

export function imageCount(request: StructuredRequest): number {
  return request.content.filter((part) => part.type === 'image').length;
}

export function makeUser(id: string, role: UserRole, phone: string | null = null): User {
  const now = new Date('2026-12-10T00:00:00.000Z').toISOString();
  return {
    id,
    phone,
    email: role === 'warga' ? null : `${id}@laporrw.test`,
    displayName: `${role} ${id}`,
    role,
    consentAcceptedAt: role === 'warga' ? now : null,
    isActive: true,
    createdAt: now,
    updatedAt: now,
  };
}
