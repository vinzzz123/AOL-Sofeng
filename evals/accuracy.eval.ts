import fs from 'node:fs';
import path from 'node:path';
import Anthropic from '@anthropic-ai/sdk';
import { afterAll, describe, expect, it } from 'vitest';
import { z } from 'zod';
import { suggestScheduleUseCase } from '@/application/suggest-schedule';
import { DAMAGE_TYPES } from '@/config/constants';
import { buildHotspotFacts, clusterByDistance, type HotspotCase } from '@/domain/hotspot';
import { jakartaDate } from '@/domain/schedule';
import type { PriorityLabel, User } from '@/domain/types';
import { ClaudeAiService } from '@/infrastructure/ai/claude-ai-service';
import type { AiCallMeta } from '@/infrastructure/ai/contracts';
import type { EvidenceImageSource } from '@/infrastructure/ai/evidence-images';
import { readAiEnv } from '@/infrastructure/ai/factory';
import { AnthropicStructuredLlm } from '@/infrastructure/ai/llm-client';
import type { SpendingGuard } from '@/infrastructure/ai/spending-guard';
import { InMemoryKasusRepository } from '@/infrastructure/repositories/in-memory-kasus-repository';
import { exportFileName } from '@/lib/export-file-name';

/**
 * Set akurasi AI (rencana uji, bagian akurasi). Memanggil Claude sungguhan, jadi berbiaya:
 * hanya jalan lewat `npm run eval` dengan ANTHROPIC_API_KEY, dan berhenti di EVAL_BUDGET_USD (bawaan 3).
 * Hasil ditulis ke evals/results/Export-AkurasiAI-<tanggal>.json untuk laporan pengujian.
 */

const ROOT = process.cwd();
const env = readAiEnv(process.env);
const LABELS: PriorityLabel[] = ['P1', 'P2', 'P3', 'P4'];
const DAMAGE = z.enum(DAMAGE_TYPES);

const UrgencyCases = z.object({
  cases: z.array(
    z.object({
      id: z.string(),
      damageType: DAMAGE,
      description: z.string(),
      distinctReporters: z.number().int().min(1),
      ageDays: z.number().min(0),
      severity: z.union([z.literal(1), z.literal(2), z.literal(3), z.literal(4)]).nullable(),
      photos: z.array(z.string()),
      expectedLabel: z.enum(['P1', 'P2', 'P3', 'P4']),
      labelledBy: z.string(),
    }),
  ),
});

const ReportSide = z.object({ damageType: DAMAGE, description: z.string(), photos: z.array(z.string()) });
const DuplicateCases = z.object({
  cases: z.array(
    z.object({
      id: z.string(),
      newReport: ReportSide,
      candidate: ReportSide.extend({ distanceMeters: z.number().min(0) }),
      expected: z.enum(['same', 'unclear', 'different']),
      labelledBy: z.string(),
    }),
  ),
});

function readCases<T extends z.ZodTypeAny>(file: string, schema: T): z.infer<T> {
  return schema.parse(JSON.parse(fs.readFileSync(path.join(ROOT, 'evals', 'cases', file), 'utf8')));
}

class EvalBudget implements SpendingGuard {
  spent = 0;
  constructor(private readonly capUsd: number) {}
  async isWithinBudget() {
    return this.spent < this.capUsd;
  }
  add(meta: AiCallMeta) {
    this.spent += meta.estimatedCostUsd;
  }
}

/** Foto lokal dari evals/photos dikirim sebagai base64 (hanya untuk set akurasi). */
const localImages: EvidenceImageSource = {
  async imagesFor(paths) {
    return paths.map((p) => {
      const ext = path.extname(p).toLowerCase();
      const mediaType = ext === '.png' ? 'image/png' : ext === '.webp' ? 'image/webp' : 'image/jpeg';
      return { base64: fs.readFileSync(path.join(ROOT, 'evals', 'photos', p)).toString('base64'), mediaType };
    });
  },
};

const budget = new EvalBudget(Number(process.env.EVAL_BUDGET_USD ?? 3));
const report: Record<string, unknown> = { model: env.model, startedAt: new Date().toISOString() };

function makeService(): ClaudeAiService {
  const llm = new AnthropicStructuredLlm(new Anthropic({ apiKey: env.apiKey ?? undefined }), { model: env.model });
  return new ClaudeAiService({ llm, images: localImages, budget });
}

const pct = (n: number, total: number) => (total === 0 ? 0 : Math.round((n / total) * 1000) / 10);

describe.skipIf(env.apiKey === null)('Set akurasi AI (memanggil Claude sungguhan)', () => {
  const ai = makeService();

  it('urgensi FR-60: minimal 80% tepat atau selisih satu label', async () => {
    const { cases } = readCases('urgency.json', UrgencyCases);
    const now = Date.now();
    const rows = [];
    for (const c of cases) {
      const result = await ai.scoreUrgency({
        kasusId: c.id,
        damageType: c.damageType,
        description: c.description,
        severity: c.severity,
        distinctReporters: c.distinctReporters,
        createdAt: new Date(now - c.ageDays * 86_400_000).toISOString(),
        evidencePaths: c.photos,
      });
      budget.add(result);
      const diff = Math.abs(LABELS.indexOf(result.label) - LABELS.indexOf(c.expectedLabel));
      rows.push({ id: c.id, expected: c.expectedLabel, got: result.label, score: result.score, danger: result.dangerScore, exact: diff === 0, withinOne: diff <= 1, usedFallback: result.usedFallback, errorCode: result.errorCode, reason: result.reason, labelledBy: c.labelledBy });
    }
    const exact = rows.filter((r) => r.exact).length;
    const withinOne = rows.filter((r) => r.withinOne).length;
    report.urgency = { total: rows.length, exactPct: pct(exact, rows.length), withinOnePct: pct(withinOne, rows.length), fallbacks: rows.filter((r) => r.usedFallback).length, rows };
    console.table(rows.map(({ id, expected, got, score, danger, errorCode }) => ({ id, expected, got, score, danger, errorCode })));
    expect(withinOne / rows.length).toBeGreaterThanOrEqual(0.8);
  });

  it('duplikat FR-61: minimal 80% jawaban sama dengan label manusia', async () => {
    const { cases } = readCases('duplicate.json', DuplicateCases);
    const rows = [];
    for (const c of cases) {
      const result = await ai.checkDuplicate({
        laporanId: `LP-E${c.id}`,
        damageType: c.newReport.damageType,
        description: c.newReport.description,
        lat: 0,
        lng: 0,
        evidencePaths: c.newReport.photos,
        candidates: [
          {
            kasusId: 'KS-9001',
            damageType: c.candidate.damageType,
            lat: 0,
            lng: 0,
            status: 'DILAPORKAN',
            priorityScore: 50,
            priorityLabel: 'P2',
            distinctReporters: 1,
            distanceMeters: c.candidate.distanceMeters,
            createdAt: new Date().toISOString(),
            description: c.candidate.description,
            evidencePaths: c.candidate.photos,
          },
        ],
      });
      budget.add(result);
      rows.push({ id: c.id, expected: c.expected, got: result.aiAnswer, verdict: result.verdict, agree: result.aiAnswer === c.expected, errorCode: result.errorCode, reason: result.reason, labelledBy: c.labelledBy });
    }
    const agree = rows.filter((r) => r.agree).length;
    report.duplicate = { total: rows.length, agreementPct: pct(agree, rows.length), rows };
    console.table(rows.map(({ id, expected, got, verdict, errorCode }) => ({ id, expected, got, verdict, errorCode })));
    expect(agree / rows.length).toBeGreaterThanOrEqual(0.8);
  });

  it('saran jadwal FR-64: 10 skenario untuk dinilai manusia (benar dan berguna, 1-5)', async () => {
    const koordinator: User = { id: 'eval-koor', phone: null, email: null, displayName: 'Koordinator', role: 'koordinator', consentAcceptedAt: null, isActive: true, createdAt: '', updatedAt: '' };
    const workers = [{ id: 'w1', name: 'Petugas 1' }, { id: 'w2', name: 'Petugas 2' }];
    const scenarios = [];
    for (let i = 0; i < 10; i += 1) {
      const jobs = Array.from({ length: 2 + (i % 5) }, (_, j) => {
        const score = 30 + ((i * 17 + j * 23) % 65);
        return { kasusId: `KS-${8000 + i * 10 + j}`, damageType: DAMAGE_TYPES[(i + j) % DAMAGE_TYPES.length]!, priorityScore: score, priorityLabel: (score >= 75 ? 'P1' : score >= 50 ? 'P2' : 'P3') as PriorityLabel, durationHours: 1 + ((i + j) % 4), crewSize: ((i + j) % 3 === 0 ? 2 : 1) as 1 | 2 };
      });
      const existing = i % 2 === 1 ? [{ kasusId: 'KS-7999', workerId: 'w1', start: jakartaDate('2026-12-14', 8), end: jakartaDate('2026-12-14', 10) }] : [];
      const result = await suggestScheduleUseCase({ actor: koordinator, jobs, workers, existing, now: jakartaDate('2026-12-14', 8) }, { aiService: ai, aiRuns: new InMemoryKasusRepository() });
      scenarios.push({ scenario: i + 1, jobs, planned: result.planned, unplaced: result.unplaced, explanation: result.explanation, humanScore: null });
    }
    report.schedule = { note: 'Isi humanScore 1-5 per skenario: apakah penjelasan benar dan berguna.', scenarios };
    expect(scenarios.filter((s) => s.explanation !== null).length).toBeGreaterThan(0);
  });

  it('titik rawan FR-63: 10 area untuk dinilai manusia (benar dan berguna, 1-5)', async () => {
    const cases: HotspotCase[] = [];
    for (let k = 0; k < 10; k += 1) {
      const count = 2 + (k % 4);
      for (let n = 0; n < count; n += 1) {
        const created = Date.parse('2026-08-01T00:00:00.000Z') + (k * 3 + n * (10 + k)) * 86_400_000;
        const finished = n < count - 1 ? new Date(created + (2 + ((k + n) % 6)) * 86_400_000).toISOString() : null;
        cases.push({ kasusId: `KS-${6000 + k * 10 + n}`, damageType: DAMAGE_TYPES[k % 5]!, status: finished ? 'SELESAI' : 'DILAPORKAN', createdAt: new Date(created).toISOString(), finishedAt: finished, addressHint: `Gang ${['Melati', 'Mawar', 'Anggrek', 'Kenanga', 'Kamboja', 'Dahlia', 'Teratai', 'Flamboyan', 'Cempaka', 'Seroja'][k]}`, lat: -6.2 - k * 0.002, lng: 106.78 });
      }
    }
    const facts = buildHotspotFacts(clusterByDistance(cases), { topN: 10 });
    const result = await ai.summariseHotspots({ hotspots: facts });
    budget.add(result);
    report.hotspot = { note: 'Isi humanScore 1-5 per titik rawan.', errorCode: result.errorCode, items: result.items.map((item) => ({ ...item, facts: facts.find((f) => f.clusterId === item.clusterId), humanScore: null })) };
    expect(result.items).toHaveLength(facts.length);
  });

  afterAll(() => {
    report.finishedAt = new Date().toISOString();
    report.estimatedCostUsd = Math.round(budget.spent * 10_000) / 10_000;
    const dir = path.join(ROOT, 'evals', 'results');
    fs.mkdirSync(dir, { recursive: true });
    const file = path.join(dir, exportFileName('AkurasiAI', new Date().toISOString().slice(0, 10), 'json'));
    fs.writeFileSync(file, `${JSON.stringify(report, null, 2)}\n`);
    console.log(`Hasil akurasi ditulis ke ${file} (estimasi biaya $${report.estimatedCostUsd})`);
  });
});
