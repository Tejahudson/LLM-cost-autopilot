import type {
  AnalyticsSummary,
  DifficultyBand,
  HeatmapCell,
  ModelTier,
} from "@/types/router";
import { getCurrentPeriodKey } from "@/lib/pricing";
import { evaluateBudgetPolicy } from "@/lib/budget";
import { isProviderConfigured } from "@/lib/providers";
import type { StorageAdapter } from "@/lib/storage/interface";

const BANDS: DifficultyBand[] = ["easy", "medium", "hard"];
const TIERS: ModelTier[] = ["cheap", "mid", "expert"];

export async function buildAnalyticsSummary(
  storage: StorageAdapter
): Promise<AnalyticsSummary> {
  const policy = await storage.getPolicy();
  const periodKey = getCurrentPeriodKey();
  const budgetState = await storage.getBudgetState(
    periodKey,
    policy.monthlyBudgetUsd
  );
  const budgetEval = evaluateBudgetPolicy(budgetState, policy);
  const logs = await storage.getLogs(120);
  const alerts = await storage.getAlerts(25);

  const blockedRequests = logs.filter((l) => l.status === "blocked").length;
  const validLogs = logs.filter(
    (l) => l.status !== "rejected" && l.status !== "blocked"
  );
  const totalRequests = validLogs.length;
  const totalCostUsd = validLogs.reduce((acc, l) => acc + l.costUsd, 0);
  const baselineCostUsd = validLogs.reduce(
    (acc, l) => acc + l.baselineCostUsd,
    0
  );
  const totalSavedUsd = Math.max(0, baselineCostUsd - totalCostUsd);
  const savingsPct =
    baselineCostUsd > 0 ? (totalSavedUsd / baselineCostUsd) * 100 : 0;

  const avgLatencyMs =
    totalRequests > 0
      ? Math.round(
          validLogs.reduce((acc, l) => acc + l.latencyMs, 0) / totalRequests
        )
      : 0;

  const qualityLogs = validLogs.filter((l) => l.qualityScore !== null);
  const avgQualityPct =
    qualityLogs.length > 0
      ? (qualityLogs.reduce((acc, l) => acc + (l.qualityScore ?? 0), 0) /
          qualityLogs.length) *
        100
      : 0;

  const escalatedCount = validLogs.filter((l) => Boolean(l.escalatedFrom)).length;
  const escalationRatePct =
    totalRequests > 0 ? (escalatedCount / totalRequests) * 100 : 0;

  const tierDistribution = TIERS.map((tier) => {
    const items = validLogs.filter((l) => l.modelTier === tier);
    return {
      tier,
      count: items.length,
      pct: totalRequests > 0 ? Number(((items.length / totalRequests) * 100).toFixed(1)) : 0,
      costUsd: Number(items.reduce((acc, l) => acc + l.costUsd, 0).toFixed(6)),
    };
  });

  const heatmap: HeatmapCell[] = [];
  for (const difficultyBand of BANDS) {
    for (const modelTier of TIERS) {
      const matches = validLogs.filter(
        (l) => l.difficultyBand === difficultyBand && l.modelTier === modelTier
      );
      const count = matches.length;
      const avgCostUsd =
        count > 0
          ? Number(
              (matches.reduce((acc, m) => acc + m.costUsd, 0) / count).toFixed(6)
            )
          : 0;
      const avgQualityPctCell =
        count > 0
          ? Number(
              (
                (matches.reduce((acc, m) => acc + (m.qualityScore ?? 0.8), 0) /
                  count) *
                100
              ).toFixed(1)
            )
          : 0;

      heatmap.push({
        difficultyBand,
        modelTier,
        count,
        avgCostUsd,
        avgQualityPct: avgQualityPctCell,
      });
    }
  }

  // Chronological spend series (oldest -> newest)
  const chronological = [...validLogs].reverse();
  let runningActual = 0;
  let runningBaseline = 0;
  const spendSeries = chronological.map((item, idx) => {
    runningActual += item.costUsd;
    runningBaseline += item.baselineCostUsd;
    return {
      index: idx + 1,
      label: `#${idx + 1}`,
      cumulativeActualUsd: Number(runningActual.toFixed(6)),
      cumulativeBaselineUsd: Number(runningBaseline.toFixed(6)),
      tier: item.modelTier,
    };
  });

  return {
    storageMode: storage.mode,
    providersConfigured: {
      openai: isProviderConfigured("openai"),
      anthropic: isProviderConfigured("anthropic"),
    },
    budget: {
      ...budgetState,
      utilizationPct: budgetEval.utilizationPct,
      remainingUsd: budgetEval.remainingUsd,
      status: budgetEval.mode,
    },
    policy,
    totals: {
      totalRequests,
      totalCostUsd: Number(totalCostUsd.toFixed(6)),
      baselineCostUsd: Number(baselineCostUsd.toFixed(6)),
      totalSavedUsd: Number(totalSavedUsd.toFixed(6)),
      savingsPct: Number(savingsPct.toFixed(1)),
      avgLatencyMs,
      avgQualityPct: Number(avgQualityPct.toFixed(1)),
      escalationRatePct: Number(escalationRatePct.toFixed(1)),
      blockedRequests,
    },
    tierDistribution,
    heatmap,
    spendSeries,
    recentLogs: logs.slice(0, 40),
    alerts,
  };
}
