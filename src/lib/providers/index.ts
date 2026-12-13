import type { DifficultyBand, ModelTier } from "@/types/router";
import { getModelSpec } from "@/lib/pricing";
import { callAnthropicModel } from "./anthropic";
import { callMockModel } from "./mock";
import { callOpenAIModel } from "./openai";
import type { ProviderCallResult } from "./types";

export function isProviderConfigured(provider: "openai" | "anthropic"): boolean {
  if (provider === "openai") return Boolean(process.env.OPENAI_API_KEY);
  return Boolean(process.env.ANTHROPIC_API_KEY);
}

export async function invokeModel(params: {
  modelId: string;
  tier: ModelTier;
  difficultyBand: DifficultyBand;
  query: string;
  context?: string;
  simulateMock?: boolean;
}): Promise<ProviderCallResult> {
  const { modelId, tier, difficultyBand, query, context, simulateMock } = params;
  const spec = getModelSpec(modelId);

  if (simulateMock || !isProviderConfigured(spec.provider)) {
    return callMockModel(modelId, tier, difficultyBand, query);
  }

  if (spec.provider === "anthropic") {
    return callAnthropicModel(modelId, query, context);
  }
  return callOpenAIModel(modelId, query, context);
}
