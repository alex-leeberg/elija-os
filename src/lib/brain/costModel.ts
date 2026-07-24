/**
 * Phase 9.7 — Live LLM cost estimator (client-side).
 *
 * Pricing snapshot — verify against current Lovable AI Gateway / Google
 * pricing periodically. Costs are USD per 1M tokens.
 */
export const PRICING_LAST_UPDATED = "2025-11";

export const MODEL_PRICING = {
  "google/gemini-2.5-flash": { inputPer1M: 0.3, outputPer1M: 2.5 },
  "google/gemini-2.5-flash-lite": { inputPer1M: 0.1, outputPer1M: 0.4 },
  "google/gemini-2.5-pro": { inputPer1M: 1.25, outputPer1M: 10.0 },
} as const;

export type CostModelInput = {
  heartbeatMinutes: number;
  model: keyof typeof MODEL_PRICING;
  /** Estimated event-driven wakeups per day (anomalies). */
  estimatedEventTriggersPerDay?: number;
  /** Average context size sent per call (system prompt + data). */
  avgInputTokens?: number;
  /** Average tokens emitted (tool call + brief reasoning). */
  avgOutputTokens?: number;
};

export type CostBreakdown = {
  runsPerDay: number;
  scheduledRunsPerDay: number;
  eventRunsPerDay: number;
  inputTokensPerDay: number;
  outputTokensPerDay: number;
  dailyCostUsd: number;
  monthlyCostUsd: number;
  inputCostPer1M: number;
  outputCostPer1M: number;
};

export function estimateCost(input: CostModelInput): CostBreakdown {
  const interval = Math.max(1, input.heartbeatMinutes);
  const scheduledRunsPerDay = (24 * 60) / interval;
  const eventRunsPerDay = input.estimatedEventTriggersPerDay ?? 4;
  const runsPerDay = scheduledRunsPerDay + eventRunsPerDay;

  const avgIn = input.avgInputTokens ?? 4500;
  const avgOut = input.avgOutputTokens ?? 350;
  const pricing = MODEL_PRICING[input.model];

  const inputTokensPerDay = runsPerDay * avgIn;
  const outputTokensPerDay = runsPerDay * avgOut;

  const dailyCostUsd =
    (inputTokensPerDay * pricing.inputPer1M + outputTokensPerDay * pricing.outputPer1M) /
    1_000_000;

  return {
    runsPerDay,
    scheduledRunsPerDay,
    eventRunsPerDay,
    inputTokensPerDay,
    outputTokensPerDay,
    dailyCostUsd,
    monthlyCostUsd: dailyCostUsd * 30,
    inputCostPer1M: pricing.inputPer1M,
    outputCostPer1M: pricing.outputPer1M,
  };
}

export function formatUsd(amount: number): string {
  if (amount >= 1) return `$${amount.toFixed(2)}`;
  if (amount >= 0.01) return `$${amount.toFixed(3)}`;
  return `$${amount.toFixed(4)}`;
}
