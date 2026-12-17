import crypto from "crypto";
import type {
  AlertEvent,
  DifficultyBand,
  ModelTier,
  RouteQueryInput,
  RouteQueryResponse,
  RoutingMode,
  RoutingPolicy,
} from "@/types/router";
import {
  calculateTokenCostUsd,
  getCurrentPeriodKey,
  getModelSpec,
} from "@/lib/pricing";
import { estimateDifficultyHeuristic, scoreToBand } from "@/lib/difficulty";
import {
  checkRateLimit,
  dispatchAlertWebhook,
  evaluateBudgetPolicy,
} from "@/lib/budget";
import {
  evaluateInputGuardrails,
  evaluateOutputGuardrails,
} from "@/lib/guardrails";
import { invokeModel, isProviderConfigured } from "@/lib/providers";
import type { StorageAdapter } from "@/lib/storage/interface";

export class RouterGatewayError extends Error {
  readonly statusCode: number;
  readonly code: string;
  readonly details?: Record<string, unknown>;

  constructor(
    message: string,
    statusCode = 400,
    code = "ROUTER_ERROR",
    details?: Record<string, unknown>
  ) {
    super(message);
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
  }
}

const HEDGING_PHRASES = [
  "i'm not sure",
  "i am not sure",
  "not completely sure",
  "i cannot be certain",
  "unable to verify",
  "as an ai, i cannot",
];

function needsCascadeEscalation(
  answer: string,
  difficultyScore: number,
  effectiveHighThreshold: number
): ModelTier | null {
  const lower = answer.toLowerCase();
  const hasHedging = HEDGING_PHRASES.some((phrase) => lower.includes(phrase));
  const tooShortForComplex =
    difficultyScore >= effectiveHighThreshold && answer.trim().length < 140;

  if (hasHedging || tooShortForComplex) {
    return difficultyScore >= effectiveHighThreshold ? "expert" : "mid";
  }
  return null;
}

function modelForTier(tier: ModelTier, policy: RoutingPolicy): string {
  if (tier === "cheap") return policy.cheapModel;
  if (tier === "mid") return policy.midModel;
  return policy.expertModel;
}

function selectTierFromDifficulty(
  score: number,
  thresholds: { mid: number; high: number }
): ModelTier {
  if (score >= thresholds.high) return "expert";
  if (score >= thresholds.mid) return "mid";
  return "cheap";
}

function estimateQualityScore(
  modelId: string,
  band: DifficultyBand,
  answer: string
): number {
  const spec = getModelSpec(modelId);
  let base = spec.qualityProfile[band];
  const lower = answer.toLowerCase();
  if (HEDGING_PHRASES.some((p) => lower.includes(p))) {
    base -= 0.14;
  }
  return Number(Math.max(0.25, Math.min(0.99, base)).toFixed(3));
}

async function classifyDifficultyWithLlm(
  query: string,
  policy: RoutingPolicy,
  simulateMock?: boolean
): Promise<{ score: number; costUsd: number; usedClassifier: boolean }> {
  const spec = getModelSpec(policy.cheapModel);
  if (simulateMock || !isProviderConfigured(spec.provider)) {
    return { score: -1, costUsd: 0, usedClassifier: false };
  }

  try {
    const res = await invokeModel({
      modelId: policy.cheapModel,
      tier: "cheap",
      difficultyBand: "easy",
      query: `Rate the complexity of the following user prompt from 0.0 (trivial) to 1.0 (expert reasoning). Respond ONLY with a decimal number like 0.35.\n\nPrompt: ${query}`,
      simulateMock: false,
    });
    const match = res.answer.match(/0?\.\d+|1(?:\.0+)?|0/);
    const parsed = match ? Number(match[0]) : NaN;
    const costUsd = calculateTokenCostUsd(
      policy.cheapModel,
      res.promptTokens,
      res.completionTokens
    );
    if (!Number.isNaN(parsed) && parsed >= 0 && parsed <= 1) {
      return { score: parsed, costUsd, usedClassifier: true };
    }
    return { score: -1, costUsd, usedClassifier: false };
  } catch {
    return { score: -1, costUsd: 0, usedClassifier: false };
  }
}

export async function routeQuery(
  input: RouteQueryInput,
  storage: StorageAdapter
): Promise<RouteQueryResponse> {
  const query = input.query?.trim();
  if (!query) {
    throw new RouterGatewayError("Query cannot be empty.", 400, "EMPTY_QUERY");
  }

  const policy = await storage.getPolicy();
  const periodKey = getCurrentPeriodKey();
  const rateKey = input.userId || "global";

  const rateCheck = checkRateLimit(rateKey, policy.rateLimitPerMinute);
  if (!rateCheck.allowed) {
    const alert = await storage.insertAlert({
      type: "rate_limit",
      severity: "warning",
      message: `Rate limit (${policy.rateLimitPerMinute} req/min) exceeded for "${rateKey}".`,
      metadata: { rateKey, count: rateCheck.currentCount },
    });
    void dispatchAlertWebhook(alert);
    throw new RouterGatewayError(
      `Rate limit exceeded (${policy.rateLimitPerMinute} requests/min). Please retry shortly.`,
      429,
      "RATE_LIMITED"
    );
  }

  const budgetBefore = await storage.getBudgetState(
    periodKey,
    policy.monthlyBudgetUsd
  );
  const budgetEval = evaluateBudgetPolicy(budgetBefore, policy);
  const alertsTriggered: AlertEvent[] = [];

  const queryHash = crypto
    .createHash("sha256")
    .update(query)
    .digest("hex")
    .slice(0, 12);
  const queryPreview = query.length > 140 ? `${query.slice(0, 137)}...` : query;

  // Pre-model safety & jailbreak guardrail ($0 spend when blocked)
  if (policy.guardrailsEnabled) {
    const inputGuard = await evaluateInputGuardrails(query, input.context, {
      simulateMock: input.simulateMock,
    });
    if (!inputGuard.allowed) {
      const guardAlert = await storage.insertAlert({
        type: "guardrail_blocked",
        severity: "critical",
        message:
          inputGuard.reason ??
          "Blocked prompt by input safety guardrails.",
        metadata: {
          stage: "input",
          categories: inputGuard.categories,
          queryHash,
        },
      });
      void dispatchAlertWebhook(guardAlert);

      await storage.insertLog({
        queryPreview,
        queryHash,
        category: inputGuard.categories[0] ?? "safety_blocked",
        estimatedDifficulty: 0,
        difficultyBand: "easy",
        chosenModel: "guardrail",
        modelTier: "cheap",
        escalatedFrom: null,
        promptTokens: 0,
        completionTokens: 0,
        totalTokens: 0,
        costUsd: 0,
        baselineCostUsd: 0,
        latencyMs: 0,
        qualityScore: null,
        budgetMode: budgetEval.mode,
        status: "blocked",
        errorMessage: inputGuard.reason,
      });

      throw new RouterGatewayError(
        inputGuard.reason ?? "Request blocked by safety guardrails.",
        403,
        "GUARDRAIL_BLOCKED",
        {
          stage: "input",
          categories: inputGuard.categories,
        }
      );
    }
  }

  // Estimate difficulty
  const activeMode: RoutingMode = input.forceMode ?? policy.routingMode;
  const heuristic = estimateDifficultyHeuristic(
    query,
    input.context,
    budgetEval.effectiveThresholds.mid,
    budgetEval.effectiveThresholds.high
  );

  let difficultyScore = heuristic.score;
  let classifierCostUsd = 0;
  let difficultyReasons = [...heuristic.reasons];

  if (activeMode === "llm_classifier") {
    const classified = await classifyDifficultyWithLlm(
      query,
      policy,
      input.simulateMock
    );
    classifierCostUsd = classified.costUsd;
    if (classified.usedClassifier && classified.score >= 0) {
      difficultyScore = Number(
        (classified.score * 0.7 + heuristic.score * 0.3).toFixed(3)
      );
      difficultyReasons.unshift(
        `LLM classifier (${policy.cheapModel}) rated complexity ${classified.score.toFixed(2)}`
      );
    } else {
      difficultyReasons.unshift(
        "LLM classifier fell back to fast local heuristic (no live key or mock mode)"
      );
    }
  }

  const difficultyBand = scoreToBand(
    difficultyScore,
    policy.difficultyThresholdMid,
    policy.difficultyThresholdHigh
  );

  if (budgetEval.shouldReject) {
    const capAlert = await storage.insertAlert({
      type: "hard_cap_reached",
      severity: "critical",
      message: budgetEval.reason ?? "Monthly budget cap reached; request rejected.",
      metadata: { periodKey, usedUsd: budgetBefore.usedUsd, limitUsd: policy.monthlyBudgetUsd },
    });
    alertsTriggered.push(capAlert);
    void dispatchAlertWebhook(capAlert);

    await storage.insertLog({
      queryPreview,
      queryHash,
      category: heuristic.category,
      estimatedDifficulty: difficultyScore,
      difficultyBand,
      chosenModel: "none",
      modelTier: "cheap",
      escalatedFrom: null,
      promptTokens: 0,
      completionTokens: 0,
      totalTokens: 0,
      costUsd: 0,
      baselineCostUsd: 0,
      latencyMs: 0,
      qualityScore: null,
      budgetMode: "capped",
      status: "rejected",
      errorMessage: budgetEval.reason,
    });

    throw new RouterGatewayError(
      budgetEval.reason ?? "Monthly budget cap reached.",
      429,
      "BUDGET_EXCEEDED"
    );
  }

  // Initial tier selection
  let selectedTier: ModelTier =
    activeMode === "cascade"
      ? "cheap"
      : selectTierFromDifficulty(difficultyScore, budgetEval.effectiveThresholds);

  if (budgetEval.mode === "capped") {
    selectedTier = "cheap";
    difficultyReasons.push("Hard budget cap active: forced cheap-only routing");
  } else if (budgetEval.mode === "throttled") {
    difficultyReasons.push(
      `Soft budget cap active (${budgetEval.utilizationPct}%): tightened routing thresholds`
    );
  }

  let chosenModel = modelForTier(selectedTier, policy);
  let escalatedFrom: string | null = null;
  let fallbackFrom: string | null = null;
  let totalPromptTokens = 0;
  let totalCompletionTokens = 0;
  let totalLatencyMs = 0;
  let totalCostUsd = classifierCostUsd;

  // Execute primary model call with fallback resilience
  let callResult;
  try {
    callResult = await invokeModel({
      modelId: chosenModel,
      tier: selectedTier,
      difficultyBand,
      query,
      context: input.context,
      simulateMock: input.simulateMock,
    });
  } catch (primaryErr) {
    const fallbackTier: ModelTier =
      selectedTier === "expert" ? "mid" : selectedTier === "mid" ? "cheap" : "mid";
    const fallbackModel = modelForTier(fallbackTier, policy);
    fallbackFrom = chosenModel;
    chosenModel = fallbackModel;
    selectedTier = fallbackTier;

    const fbAlert = await storage.insertAlert({
      type: "provider_fallback",
      severity: "warning",
      message: `Primary model ${fallbackFrom} failed (${primaryErr instanceof Error ? primaryErr.message : "unknown error"}); fell back to ${fallbackModel}.`,
      metadata: { from: fallbackFrom, to: fallbackModel },
    });
    alertsTriggered.push(fbAlert);
    void dispatchAlertWebhook(fbAlert);

    callResult = await invokeModel({
      modelId: chosenModel,
      tier: selectedTier,
      difficultyBand,
      query,
      context: input.context,
      simulateMock: input.simulateMock,
    });
  }

  totalPromptTokens += callResult.promptTokens;
  totalCompletionTokens += callResult.completionTokens;
  totalLatencyMs += callResult.latencyMs;
  totalCostUsd += calculateTokenCostUsd(
    chosenModel,
    callResult.promptTokens,
    callResult.completionTokens
  );

  // Cascade escalation if enabled & not budget-capped
  const allowCascade =
    budgetEval.mode !== "capped" &&
    selectedTier === "cheap" &&
    (activeMode === "cascade" || policy.cascadeEnabled);

  if (allowCascade) {
    const escalationTarget = needsCascadeEscalation(
      callResult.answer,
      difficultyScore,
      budgetEval.effectiveThresholds.high
    );
    if (escalationTarget && escalationTarget !== "cheap") {
      const targetModel = modelForTier(escalationTarget, policy);
      escalatedFrom = chosenModel;
      chosenModel = targetModel;
      selectedTier = escalationTarget;

      const escalatedResult = await invokeModel({
        modelId: chosenModel,
        tier: selectedTier,
        difficultyBand,
        query,
        context: input.context,
        simulateMock: input.simulateMock,
      });

      totalPromptTokens += escalatedResult.promptTokens;
      totalCompletionTokens += escalatedResult.completionTokens;
      totalLatencyMs += escalatedResult.latencyMs;
      totalCostUsd += calculateTokenCostUsd(
        chosenModel,
        escalatedResult.promptTokens,
        escalatedResult.completionTokens
      );
      callResult = escalatedResult;
      difficultyReasons.push(
        `Cascade escalated from ${escalatedFrom} to ${chosenModel} after low-confidence cheap check`
      );
    }
  }

  totalCostUsd = Number(totalCostUsd.toFixed(8));

  // Post-model output moderation & PII/secret scrubbing
  let finalAnswer = callResult.answer;
  let outputBlocked = false;
  let guardrailCategories: string[] = [];
  let redactionCount = 0;

  if (policy.guardrailsEnabled) {
    const outputGuard = await evaluateOutputGuardrails(callResult.answer, {
      simulateMock: input.simulateMock,
    });
    finalAnswer = outputGuard.finalOutput;
    outputBlocked = outputGuard.blocked;
    guardrailCategories = outputGuard.categories;
    redactionCount = outputGuard.redactionCount;

    if (outputGuard.blocked) {
      const outAlert = await storage.insertAlert({
        type: "guardrail_blocked",
        severity: "critical",
        message: `Output from ${chosenModel} flagged by safety guardrails (${outputGuard.categories.join(", ")}). Replaced with standard refusal.`,
        metadata: {
          stage: "output",
          model: chosenModel,
          categories: outputGuard.categories,
        },
      });
      alertsTriggered.push(outAlert);
      void dispatchAlertWebhook(outAlert);
    } else if (outputGuard.redactionCount > 0) {
      const piiAlert = await storage.insertAlert({
        type: "pii_redacted",
        severity: "warning",
        message: `Scrubbed ${outputGuard.redactionCount} sensitive item(s) (${outputGuard.redactedTypes.join(", ")}) from ${chosenModel} output.`,
        metadata: {
          model: chosenModel,
          redactionCount: outputGuard.redactionCount,
          redactedTypes: outputGuard.redactedTypes,
        },
      });
      alertsTriggered.push(piiAlert);
      void dispatchAlertWebhook(piiAlert);
    }
  }

  const baselineCostUsd = calculateTokenCostUsd(
    policy.expertModel,
    callResult.promptTokens,
    callResult.completionTokens
  );
  const savedUsd = Number(Math.max(0, baselineCostUsd - totalCostUsd).toFixed(8));
  const qualityScore = estimateQualityScore(
    chosenModel,
    difficultyBand,
    finalAnswer
  );

  const budgetAfter = await storage.incrementBudgetUsage(
    periodKey,
    policy.monthlyBudgetUsd,
    totalCostUsd
  );

  const utilBefore = (budgetBefore.usedUsd / Math.max(0.0001, policy.monthlyBudgetUsd)) * 100;
  const utilAfter = Number(
    ((budgetAfter.usedUsd / Math.max(0.0001, policy.monthlyBudgetUsd)) * 100).toFixed(2)
  );

  if (utilBefore < policy.softCapPct && utilAfter >= policy.softCapPct) {
    const softAlert = await storage.insertAlert({
      type: "soft_cap_warning",
      severity: "warning",
      message: `Monthly budget crossed ${policy.softCapPct}% soft cap ($${budgetAfter.usedUsd.toFixed(4)} / $${policy.monthlyBudgetUsd.toFixed(2)}). Auto-throttling activated.`,
      metadata: { utilAfter, periodKey },
    });
    alertsTriggered.push(softAlert);
    void dispatchAlertWebhook(softAlert);
  }

  if (utilBefore < 100 && utilAfter >= 100) {
    const hardAlert = await storage.insertAlert({
      type: "hard_cap_reached",
      severity: "critical",
      message: `Monthly budget cap of $${policy.monthlyBudgetUsd.toFixed(2)} reached! Enforcing "${policy.hardCapBehavior}" policy.`,
      metadata: { utilAfter, periodKey, hardCapBehavior: policy.hardCapBehavior },
    });
    alertsTriggered.push(hardAlert);
    void dispatchAlertWebhook(hardAlert);
  }

  await storage.insertLog({
    queryPreview,
    queryHash,
    category: heuristic.category,
    estimatedDifficulty: difficultyScore,
    difficultyBand,
    chosenModel,
    modelTier: selectedTier,
    escalatedFrom,
    promptTokens: totalPromptTokens,
    completionTokens: totalCompletionTokens,
    totalTokens: totalPromptTokens + totalCompletionTokens,
    costUsd: totalCostUsd,
    baselineCostUsd,
    latencyMs: totalLatencyMs,
    qualityScore,
    budgetMode: budgetEval.mode,
    status: outputBlocked ? "blocked" : fallbackFrom ? "fallback" : "success",
    errorMessage: outputBlocked
      ? `Output blocked (${guardrailCategories.join(", ")})`
      : null,
  });

  return {
    answer: finalAnswer,
    decision: {
      estimatedDifficulty: difficultyScore,
      difficultyBand,
      category: heuristic.category,
      reasons: difficultyReasons,
      selectedTier,
      chosenModel,
      providerUsed: callResult.providerUsed,
      escalatedFrom,
      fallbackFrom,
      budgetMode: budgetEval.mode,
      effectiveThresholds: budgetEval.effectiveThresholds,
      guardrail: {
        enabled: policy.guardrailsEnabled,
        blocked: outputBlocked,
        ...(outputBlocked ? { stage: "output" as const } : {}),
        categories: guardrailCategories,
        redactions: redactionCount,
      },
    },
    usage: {
      promptTokens: totalPromptTokens,
      completionTokens: totalCompletionTokens,
      totalTokens: totalPromptTokens + totalCompletionTokens,
      costUsd: totalCostUsd,
      baselineCostUsd,
      savedUsd,
      latencyMs: totalLatencyMs,
      qualityScore,
    },
    budget: {
      ...budgetAfter,
      utilizationPct: utilAfter,
      remainingUsd: Number(Math.max(0, policy.monthlyBudgetUsd - budgetAfter.usedUsd).toFixed(6)),
    },
    alertsTriggered,
    storageMode: storage.mode,
  };
}
