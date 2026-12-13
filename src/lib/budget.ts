import type {
  AlertEvent,
  BudgetMode,
  BudgetState,
  RoutingPolicy,
} from "@/types/router";

export interface BudgetEvaluation {
  mode: BudgetMode;
  utilizationPct: number;
  remainingUsd: number;
  shouldReject: boolean;
  effectiveThresholds: {
    mid: number;
    high: number;
  };
  reason: string | null;
}

export function evaluateBudgetPolicy(
  budget: BudgetState,
  policy: RoutingPolicy
): BudgetEvaluation {
  const limit = Math.max(0.0001, policy.monthlyBudgetUsd);
  const used = Math.max(0, budget.usedUsd);
  const utilizationPct = Number(((used / limit) * 100).toFixed(2));
  const remainingUsd = Number(Math.max(0, limit - used).toFixed(6));

  if (used >= limit) {
    return {
      mode: "capped",
      utilizationPct,
      remainingUsd: 0,
      shouldReject: policy.hardCapBehavior === "reject",
      effectiveThresholds: { mid: 1.01, high: 1.01 },
      reason:
        policy.hardCapBehavior === "reject"
          ? `Monthly budget cap ($${limit.toFixed(2)}) reached; rejecting new requests.`
          : `Monthly budget cap ($${limit.toFixed(2)}) reached; forcing cheap-only fallback tier.`,
    };
  }

  if (utilizationPct >= policy.softCapPct) {
    const effectiveMid = Number(
      Math.min(0.92, policy.difficultyThresholdMid + 0.25).toFixed(3)
    );
    const effectiveHigh = Number(
      Math.min(0.97, Math.max(effectiveMid + 0.05, policy.difficultyThresholdHigh + 0.14)).toFixed(3)
    );
    return {
      mode: "throttled",
      utilizationPct,
      remainingUsd,
      shouldReject: false,
      effectiveThresholds: { mid: effectiveMid, high: effectiveHigh },
      reason: `Budget at ${utilizationPct.toFixed(1)}% (>= ${policy.softCapPct}% soft cap); throttling mid/expert tiers.`,
    };
  }

  return {
    mode: "normal",
    utilizationPct,
    remainingUsd,
    shouldReject: false,
    effectiveThresholds: {
      mid: policy.difficultyThresholdMid,
      high: policy.difficultyThresholdHigh,
    },
    reason: null,
  };
}

// Sliding-window in-memory rate limiter per user/IP key
const rateBuckets = new Map<string, number[]>();

export function checkRateLimit(
  key: string,
  limitPerMinute: number,
  nowMs = Date.now()
): { allowed: boolean; currentCount: number } {
  const windowStart = nowMs - 60_000;
  const timestamps = (rateBuckets.get(key) ?? []).filter((ts) => ts > windowStart);

  if (timestamps.length >= limitPerMinute) {
    rateBuckets.set(key, timestamps);
    return { allowed: false, currentCount: timestamps.length };
  }

  timestamps.push(nowMs);
  rateBuckets.set(key, timestamps);
  return { allowed: true, currentCount: timestamps.length };
}

export function resetRateLimiterForTests(): void {
  rateBuckets.clear();
}

export async function dispatchAlertWebhook(
  alert: AlertEvent
): Promise<void> {
  const webhookUrl = process.env.ALERT_WEBHOOK_URL;
  if (!webhookUrl) return;

  try {
    await fetch(webhookUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        source: "llm-cost-autopilot",
        severity: alert.severity,
        type: alert.type,
        message: alert.message,
        createdAt: alert.createdAt,
        metadata: alert.metadata ?? {},
      }),
    });
  } catch {
    // Webhook delivery is best-effort and must never fail request routing
  }
}
