import type { ModelPricingSpec, ModelTier } from "@/types/router";

/**
 * Model pricing catalog (USD per 1M input / output tokens).
 * Keeping prompt and completion prices separate ensures accurate billing telemetry.
 */
export const MODEL_CATALOG: Record<string, ModelPricingSpec> = {
  "gpt-4o-mini": {
    id: "gpt-4o-mini",
    label: "GPT-4o mini",
    provider: "openai",
    tier: "cheap",
    promptPer1MUsd: 0.15,
    completionPer1MUsd: 0.6,
    avgLatencyMs: 380,
    qualityProfile: { easy: 0.96, medium: 0.79, hard: 0.56 },
  },
  "gpt-3.5-turbo": {
    id: "gpt-3.5-turbo",
    label: "GPT-3.5 Turbo",
    provider: "openai",
    tier: "cheap",
    promptPer1MUsd: 0.5,
    completionPer1MUsd: 1.5,
    avgLatencyMs: 420,
    qualityProfile: { easy: 0.93, medium: 0.72, hard: 0.48 },
  },
  "claude-3-5-haiku-latest": {
    id: "claude-3-5-haiku-latest",
    label: "Claude 3.5 Haiku",
    provider: "anthropic",
    tier: "mid",
    promptPer1MUsd: 0.8,
    completionPer1MUsd: 4.0,
    avgLatencyMs: 560,
    qualityProfile: { easy: 0.97, medium: 0.89, hard: 0.74 },
  },
  "gpt-4o": {
    id: "gpt-4o",
    label: "GPT-4o",
    provider: "openai",
    tier: "mid",
    promptPer1MUsd: 2.5,
    completionPer1MUsd: 10.0,
    avgLatencyMs: 780,
    qualityProfile: { easy: 0.98, medium: 0.93, hard: 0.87 },
  },
  "gpt-4.1": {
    id: "gpt-4.1",
    label: "GPT-4.1",
    provider: "openai",
    tier: "expert",
    promptPer1MUsd: 2.0,
    completionPer1MUsd: 8.0,
    avgLatencyMs: 1150,
    qualityProfile: { easy: 0.99, medium: 0.96, hard: 0.95 },
  },
  "claude-3-7-sonnet-latest": {
    id: "claude-3-7-sonnet-latest",
    label: "Claude 3.7 Sonnet",
    provider: "anthropic",
    tier: "expert",
    promptPer1MUsd: 3.0,
    completionPer1MUsd: 15.0,
    avgLatencyMs: 1280,
    qualityProfile: { easy: 0.99, medium: 0.97, hard: 0.96 },
  },
};

export function getModelSpec(modelId: string): ModelPricingSpec {
  return (
    MODEL_CATALOG[modelId] ?? {
      id: modelId,
      label: modelId,
      provider: modelId.startsWith("claude") ? "anthropic" : "openai",
      tier: "mid",
      promptPer1MUsd: 1.0,
      completionPer1MUsd: 3.0,
      avgLatencyMs: 700,
      qualityProfile: { easy: 0.95, medium: 0.85, hard: 0.7 },
    }
  );
}

export function calculateTokenCostUsd(
  modelId: string,
  promptTokens: number,
  completionTokens: number
): number {
  const spec = getModelSpec(modelId);
  const inputCost = (promptTokens / 1_000_000) * spec.promptPer1MUsd;
  const outputCost = (completionTokens / 1_000_000) * spec.completionPer1MUsd;
  return Number((inputCost + outputCost).toFixed(8));
}

export function getModelsByTier(tier: ModelTier): ModelPricingSpec[] {
  return Object.values(MODEL_CATALOG).filter((m) => m.tier === tier);
}

export function getCurrentPeriodKey(date = new Date()): string {
  const year = date.getUTCFullYear();
  const month = String(date.getUTCMonth() + 1).padStart(2, "0");
  return `${year}-${month}`;
}
