import type { DifficultyBand, ModelTier } from "@/types/router";
import { getModelSpec } from "@/lib/pricing";
import type { ProviderCallResult } from "./types";

function solveSimpleArithmetic(query: string): string | null {
  const cleaned = query
    .replace(/what\s+is\s+/i, "")
    .replace(/[?=]/g, "")
    .trim();
  if (!/^[\d\s+\-*/().]+$/.test(cleaned)) return null;
  try {
    const fn = new Function(`"use strict"; return (${cleaned});`);
    const result = fn();
    if (typeof result === "number" && Number.isFinite(result)) {
      return `${cleaned} = ${result}`;
    }
  } catch {
    return null;
  }
  return null;
}

export async function callMockModel(
  modelId: string,
  tier: ModelTier,
  difficultyBand: DifficultyBand,
  query: string
): Promise<ProviderCallResult> {
  const spec = getModelSpec(modelId);
  const promptTokens = Math.max(18, Math.ceil(query.length / 3.6) + 20);

  // Small deterministic delay in UI demo, zero-wait during unit tests
  if (process.env.NODE_ENV !== "test") {
    const simulatedDelay = Math.min(240, Math.round(spec.avgLatencyMs * 0.16));
    await new Promise((resolve) => setTimeout(resolve, simulatedDelay));
  }

  const mathResult = solveSimpleArithmetic(query);
  let answer = "";
  let completionTokens = 45;

  if (mathResult) {
    answer = `${mathResult} (answered directly by ${spec.label} [${tier} tier]).`;
    completionTokens = 22;
  } else if (tier === "cheap" && difficultyBand === "hard") {
    // Intentionally concise/hedged on hard prompts so cascade mode can demonstrate escalation
    answer =
      `[Simulated ${spec.label} • Cheap Tier] I'm not completely sure about every edge case here, ` +
      `but at a high level you should break the problem into smaller components and validate consistency guarantees.`;
    completionTokens = 68;
  } else if (tier === "cheap") {
    answer =
      `[Simulated ${spec.label} • Cheap Tier] ${query.trim()} — ` +
      `Here is a fast, low-cost response covering the core answer concisely without invoking expensive reasoning tokens.`;
    completionTokens = 72;
  } else if (tier === "mid") {
    answer =
      `[Simulated ${spec.label} • Mid Tier]\n` +
      `1. **Core Mechanism**: Addressing "${query.slice(0, 70)}${query.length > 70 ? "..." : ""}" requires balancing throughput, correctness, and operational simplicity.\n` +
      `2. **Practical Recommendation**: Use clear invariants, atomic persistence where state mutates, and bounded retries for transient errors.`;
    completionTokens = 195;
  } else {
    answer =
      `[Simulated ${spec.label} • Expert Tier]\n` +
      `**Deep Analysis for:** "${query.slice(0, 80)}${query.length > 80 ? "..." : ""}"\n\n` +
      `- **Architecture & Failure Modes**: Isolate state transitions behind idempotent boundaries, separate control-plane policy evaluation from data-plane execution, and guard against concurrent race conditions.\n` +
      `- **Verification Strategy**: Validate invariants under burst concurrency, benchmark latency vs. accuracy trade-offs, and enforce strict fallback degradation when external dependencies throttle.\n` +
      `- **Cost-Efficiency Note**: Only complex reasoning queries like this warrant expert-tier token rates.`;
    completionTokens = 360;
  }

  return {
    answer,
    promptTokens,
    completionTokens,
    latencyMs: spec.avgLatencyMs,
    providerUsed: "mock",
  };
}
