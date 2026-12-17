export type ModelTier = "cheap" | "mid" | "expert";
export type DifficultyBand = "easy" | "medium" | "hard";
export type RoutingMode = "heuristic" | "llm_classifier" | "cascade";
export type HardCapBehavior = "cheap_only" | "reject";
export type BudgetMode = "normal" | "throttled" | "capped";
export type LogStatus = "success" | "fallback" | "rejected" | "blocked" | "error";
export type ProviderName = "openai" | "anthropic" | "mock";

export interface ModelPricingSpec {
  id: string;
  label: string;
  provider: Exclude<ProviderName, "mock">;
  tier: ModelTier;
  promptPer1MUsd: number;
  completionPer1MUsd: number;
  avgLatencyMs: number;
  qualityProfile: Record<DifficultyBand, number>;
}

export interface RoutingPolicy {
  id: string;
  monthlyBudgetUsd: number;
  softCapPct: number;
  hardCapBehavior: HardCapBehavior;
  difficultyThresholdMid: number;
  difficultyThresholdHigh: number;
  routingMode: RoutingMode;
  cascadeEnabled: boolean;
  guardrailsEnabled: boolean;
  cheapModel: string;
  midModel: string;
  expertModel: string;
  rateLimitPerMinute: number;
  updatedAt: string;
}

export interface BudgetState {
  periodKey: string;
  limitUsd: number;
  usedUsd: number;
  requestCount: number;
  updatedAt: string;
}

export interface RouterLog {
  id: string;
  createdAt: string;
  queryPreview: string;
  queryHash: string;
  category: string;
  estimatedDifficulty: number;
  difficultyBand: DifficultyBand;
  chosenModel: string;
  modelTier: ModelTier;
  escalatedFrom: string | null;
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
  costUsd: number;
  baselineCostUsd: number;
  latencyMs: number;
  qualityScore: number | null;
  budgetMode: BudgetMode;
  status: LogStatus;
  errorMessage: string | null;
}

export interface AlertEvent {
  id: string;
  createdAt: string;
  type:
    | "soft_cap_warning"
    | "hard_cap_reached"
    | "provider_fallback"
    | "high_cost_spike"
    | "rate_limit"
    | "guardrail_blocked"
    | "pii_redacted";
  severity: "info" | "warning" | "critical";
  message: string;
  metadata?: Record<string, unknown>;
}

export interface DifficultyEstimate {
  score: number;
  band: DifficultyBand;
  category: string;
  reasons: string[];
  method: "heuristic" | "llm_classifier";
  classifierCostUsd: number;
}

export interface RouteQueryInput {
  query: string;
  context?: string;
  forceMode?: RoutingMode;
  simulateMock?: boolean;
  userId?: string;
}

export interface RouteQueryResponse {
  answer: string;
  decision: {
    estimatedDifficulty: number;
    difficultyBand: DifficultyBand;
    category: string;
    reasons: string[];
    selectedTier: ModelTier;
    chosenModel: string;
    providerUsed: ProviderName;
    escalatedFrom: string | null;
    fallbackFrom: string | null;
    budgetMode: BudgetMode;
    effectiveThresholds: {
      mid: number;
      high: number;
    };
    guardrail: {
      enabled: boolean;
      blocked: boolean;
      stage?: "input" | "output";
      categories: string[];
      redactions: number;
    };
  };
  usage: {
    promptTokens: number;
    completionTokens: number;
    totalTokens: number;
    costUsd: number;
    baselineCostUsd: number;
    savedUsd: number;
    latencyMs: number;
    qualityScore: number;
  };
  budget: BudgetState & {
    utilizationPct: number;
    remainingUsd: number;
  };
  alertsTriggered: AlertEvent[];
  storageMode: "supabase" | "local_demo";
}

export interface HeatmapCell {
  difficultyBand: DifficultyBand;
  modelTier: ModelTier;
  count: number;
  avgCostUsd: number;
  avgQualityPct: number;
}

export interface AnalyticsSummary {
  storageMode: "supabase" | "local_demo";
  providersConfigured: {
    openai: boolean;
    anthropic: boolean;
  };
  budget: BudgetState & {
    utilizationPct: number;
    remainingUsd: number;
    status: BudgetMode;
  };
  policy: RoutingPolicy;
  totals: {
    totalRequests: number;
    totalCostUsd: number;
    baselineCostUsd: number;
    totalSavedUsd: number;
    savingsPct: number;
    avgLatencyMs: number;
    avgQualityPct: number;
    escalationRatePct: number;
    blockedRequests: number;
  };
  tierDistribution: Array<{
    tier: ModelTier;
    count: number;
    pct: number;
    costUsd: number;
  }>;
  heatmap: HeatmapCell[];
  spendSeries: Array<{
    index: number;
    label: string;
    cumulativeActualUsd: number;
    cumulativeBaselineUsd: number;
    tier: ModelTier;
  }>;
  recentLogs: RouterLog[];
  alerts: AlertEvent[];
}
