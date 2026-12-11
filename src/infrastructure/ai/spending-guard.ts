import { jakartaDate, jakartaParts } from '@/domain/schedule';
import type { AiRunRepository } from '@/infrastructure/repositories/contracts';

/** Batas biaya AI (FR-66, NFR-07). Bila habis, fitur AI memakai kode sampai hari berikutnya. */
export interface SpendingGuard {
  isWithinBudget(): Promise<boolean>;
}

/** Menjumlah biaya ai_runs sejak tengah malam WIB; status tersimpan di database, bukan di memori proses. */
export class DailySpendingGuard implements SpendingGuard {
  constructor(
    private readonly aiRuns: Pick<AiRunRepository, 'sumEstimatedCostSince'>,
    private readonly dailyBudgetUsd: number,
    private readonly now: () => Date = () => new Date(),
  ) {}

  async isWithinBudget(): Promise<boolean> {
    const startOfDay = jakartaDate(jakartaParts(this.now()).dateKey, 0);
    const spent = await this.aiRuns.sumEstimatedCostSince(startOfDay.toISOString());
    return spent < this.dailyBudgetUsd;
  }
}
