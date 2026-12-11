import { AI_MODEL_PRICING_USD_PER_MTOK } from '@/config/constants';

const HIGHEST_KNOWN_RATE = Object.values(AI_MODEL_PRICING_USD_PER_MTOK).reduce(
  (max, rate) => (rate.input > max.input ? rate : max),
  { input: 0, output: 0 },
);

/** Estimasi biaya satu panggilan (USD). Model tak dikenal memakai tarif tertinggi agar batas biaya aman. */
export function estimateCostUsd(model: string, inputTokens: number, outputTokens: number): number {
  const rate = AI_MODEL_PRICING_USD_PER_MTOK[model] ?? HIGHEST_KNOWN_RATE;
  const cost = (inputTokens * rate.input + outputTokens * rate.output) / 1_000_000;
  return Math.round(cost * 1_000_000) / 1_000_000;
}
