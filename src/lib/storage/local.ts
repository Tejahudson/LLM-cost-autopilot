import fs from "fs";
import path from "path";
import crypto from "crypto";
import type {
  AlertEvent,
  BudgetState,
  RouterLog,
  RoutingPolicy,
} from "@/types/router";
import { getCurrentPeriodKey } from "@/lib/pricing";
import type { StorageAdapter } from "./interface";

interface LocalDbPayload {
  policy: RoutingPolicy;
  budgets: Record<string, BudgetState>;
  logs: RouterLog[];
  alerts: AlertEvent[];
}

const DB_FILE_PATH = path.join(process.cwd(), ".router-demo-db.json");

export function getDefaultPolicy(): RoutingPolicy {
  return {
    id: "default",
    monthlyBudgetUsd: Number(process.env.BUDGET_LIMIT_MONTHLY ?? 100),
    softCapPct: 80,
    hardCapBehavior: "cheap_only",
    difficultyThresholdMid: Number(process.env.DIFFICULTY_THRESHOLD_MID ?? 0.45),
    difficultyThresholdHigh: Number(process.env.DIFFICULTY_THRESHOLD_HIGH ?? 0.78),
    routingMode: "heuristic",
    cascadeEnabled: true,
    guardrailsEnabled: true,
    cheapModel: "gpt-4o-mini",
    midModel: "claude-3-5-haiku-latest",
    expertModel: "gpt-4.1",
    rateLimitPerMinute: 60,
    updatedAt: new Date().toISOString(),
  };
}

function createSeededDb(): LocalDbPayload {
  const now = Date.now();
  const periodKey = getCurrentPeriodKey();
  const policy = getDefaultPolicy();

  const samples: Array<Omit<RouterLog, "id" | "createdAt" | "queryHash">> = [
    {
      queryPreview: "What is 2 + 2?",
      category: "math_trivial",
      estimatedDifficulty: 0.12,
      difficultyBand: "easy",
      chosenModel: "gpt-4o-mini",
      modelTier: "cheap",
      escalatedFrom: null,
      promptTokens: 18,
      completionTokens: 12,
      totalTokens: 30,
      costUsd: 0.0000099,
      baselineCostUsd: 0.000132,
      latencyMs: 310,
      qualityScore: 0.98,
      budgetMode: "normal",
      status: "success",
      errorMessage: null,
    },
    {
      queryPreview: "Convert 100°F to Celsius",
      category: "factual_qa",
      estimatedDifficulty: 0.16,
      difficultyBand: "easy",
      chosenModel: "gpt-4o-mini",
      modelTier: "cheap",
      escalatedFrom: null,
      promptTokens: 22,
      completionTokens: 24,
      totalTokens: 46,
      costUsd: 0.0000177,
      baselineCostUsd: 0.000236,
      latencyMs: 340,
      qualityScore: 0.97,
      budgetMode: "normal",
      status: "success",
      errorMessage: null,
    },
    {
      queryPreview: "Summarize HTTP 429 vs 503 status codes in two sentences",
      category: "summarization",
      estimatedDifficulty: 0.29,
      difficultyBand: "easy",
      chosenModel: "gpt-4o-mini",
      modelTier: "cheap",
      escalatedFrom: null,
      promptTokens: 34,
      completionTokens: 58,
      totalTokens: 92,
      costUsd: 0.0000399,
      baselineCostUsd: 0.000532,
      latencyMs: 410,
      qualityScore: 0.95,
      budgetMode: "normal",
      status: "success",
      errorMessage: null,
    },
    {
      queryPreview: "Draft a polite follow-up email for a delayed SaaS onboarding call",
      category: "writing",
      estimatedDifficulty: 0.38,
      difficultyBand: "easy",
      chosenModel: "gpt-4o-mini",
      modelTier: "cheap",
      escalatedFrom: null,
      promptTokens: 42,
      completionTokens: 110,
      totalTokens: 152,
      costUsd: 0.0000723,
      baselineCostUsd: 0.000964,
      latencyMs: 470,
      qualityScore: 0.94,
      budgetMode: "normal",
      status: "success",
      errorMessage: null,
    },
    {
      queryPreview: "Why does Postgres MVCC require periodic VACUUM and how does autovacuum work?",
      category: "architecture_explanation",
      estimatedDifficulty: 0.62,
      difficultyBand: "medium",
      chosenModel: "claude-3-5-haiku-latest",
      modelTier: "mid",
      escalatedFrom: null,
      promptTokens: 52,
      completionTokens: 240,
      totalTokens: 292,
      costUsd: 0.0010016,
      baselineCostUsd: 0.002024,
      latencyMs: 620,
      qualityScore: 0.91,
      budgetMode: "normal",
      status: "success",
      errorMessage: null,
    },
    {
      queryPreview: "Compare Redis INCRBY vs Postgres advisory locks for serverless rate limiting",
      category: "system_design",
      estimatedDifficulty: 0.68,
      difficultyBand: "medium",
      chosenModel: "claude-3-5-haiku-latest",
      modelTier: "mid",
      escalatedFrom: null,
      promptTokens: 64,
      completionTokens: 310,
      totalTokens: 374,
      costUsd: 0.0012912,
      baselineCostUsd: 0.002608,
      latencyMs: 690,
      qualityScore: 0.9,
      budgetMode: "normal",
      status: "success",
      errorMessage: null,
    },
    {
      queryPreview: "Write a SQL window query to compute 7-day rolling retention cohorts with edge cases",
      category: "coding",
      estimatedDifficulty: 0.71,
      difficultyBand: "medium",
      chosenModel: "claude-3-5-haiku-latest",
      modelTier: "mid",
      escalatedFrom: "gpt-4o-mini",
      promptTokens: 76,
      completionTokens: 290,
      totalTokens: 366,
      costUsd: 0.0012208,
      baselineCostUsd: 0.002472,
      latencyMs: 890,
      qualityScore: 0.89,
      budgetMode: "normal",
      status: "success",
      errorMessage: null,
    },
    {
      queryPreview: "Explain step-by-step how to prove soundness and implement a distributed Raft log compaction protocol in TypeScript",
      category: "complex_reasoning",
      estimatedDifficulty: 0.91,
      difficultyBand: "hard",
      chosenModel: "gpt-4.1",
      modelTier: "expert",
      escalatedFrom: null,
      promptTokens: 112,
      completionTokens: 540,
      totalTokens: 652,
      costUsd: 0.004544,
      baselineCostUsd: 0.004544,
      latencyMs: 1320,
      qualityScore: 0.96,
      budgetMode: "normal",
      status: "success",
      errorMessage: null,
    },
    {
      queryPreview: "Analyze subtle race conditions in multi-region active-active Postgres replication and design conflict resolution",
      category: "complex_reasoning",
      estimatedDifficulty: 0.88,
      difficultyBand: "hard",
      chosenModel: "gpt-4.1",
      modelTier: "expert",
      escalatedFrom: null,
      promptTokens: 98,
      completionTokens: 480,
      totalTokens: 578,
      costUsd: 0.004036,
      baselineCostUsd: 0.004036,
      latencyMs: 1210,
      qualityScore: 0.95,
      budgetMode: "normal",
      status: "success",
      errorMessage: null,
    },
    {
      queryPreview: "Design a zero-downtime migration from monolith billing to usage-based Stripe metering",
      category: "complex_reasoning",
      estimatedDifficulty: 0.82,
      difficultyBand: "hard",
      chosenModel: "gpt-4o-mini",
      modelTier: "cheap",
      escalatedFrom: null,
      promptTokens: 70,
      completionTokens: 180,
      totalTokens: 250,
      costUsd: 0.0001185,
      baselineCostUsd: 0.00158,
      latencyMs: 430,
      qualityScore: 0.58,
      budgetMode: "capped",
      status: "success",
      errorMessage: null,
    },
    {
      queryPreview: "List the 3 primary HTTP methods used in REST APIs",
      category: "factual_qa",
      estimatedDifficulty: 0.19,
      difficultyBand: "easy",
      chosenModel: "gpt-4o-mini",
      modelTier: "cheap",
      escalatedFrom: null,
      promptTokens: 25,
      completionTokens: 42,
      totalTokens: 67,
      costUsd: 0.00002895,
      baselineCostUsd: 0.000386,
      latencyMs: 320,
      qualityScore: 0.97,
      budgetMode: "normal",
      status: "success",
      errorMessage: null,
    },
    {
      queryPreview: "Debug why a Next.js App Router route handler returns stale cached JSON on Vercel",
      category: "debugging",
      estimatedDifficulty: 0.59,
      difficultyBand: "medium",
      chosenModel: "gpt-4o-mini",
      modelTier: "cheap",
      escalatedFrom: null,
      promptTokens: 54,
      completionTokens: 165,
      totalTokens: 219,
      costUsd: 0.0001071,
      baselineCostUsd: 0.001428,
      latencyMs: 460,
      qualityScore: 0.78,
      budgetMode: "throttled",
      status: "success",
      errorMessage: null,
    },
  ];

  const logs: RouterLog[] = samples.map((s, idx) => ({
    ...s,
    id: `seed-${idx + 1}`,
    createdAt: new Date(now - (samples.length - idx) * 18 * 60 * 1000).toISOString(),
    queryHash: crypto.createHash("sha256").update(s.queryPreview).digest("hex").slice(0, 12),
  }));

  const usedUsd = Number(
    logs.reduce((acc, item) => acc + item.costUsd, 0).toFixed(8)
  );

  const alerts: AlertEvent[] = [
    {
      id: "alert-seed-1",
      createdAt: new Date(now - 90 * 60 * 1000).toISOString(),
      type: "provider_fallback",
      severity: "info",
      message: "Cascade escalated SQL window query from gpt-4o-mini to claude-3-5-haiku-latest due to low confidence.",
      metadata: { from: "gpt-4o-mini", to: "claude-3-5-haiku-latest" },
    },
  ];

  return {
    policy,
    budgets: {
      [periodKey]: {
        periodKey,
        limitUsd: policy.monthlyBudgetUsd,
        usedUsd,
        requestCount: logs.length,
        updatedAt: new Date().toISOString(),
      },
    },
    logs,
    alerts,
  };
}

const globalForDb = globalThis as unknown as {
  __llmCostAutopilotDb?: LocalDbPayload;
};

export class LocalDemoStorageAdapter implements StorageAdapter {
  readonly mode = "local_demo" as const;
  private persistToDisk: boolean;

  constructor(persistToDisk = process.env.NODE_ENV !== "test") {
    this.persistToDisk = persistToDisk;
  }

  private load(): LocalDbPayload {
    if (globalForDb.__llmCostAutopilotDb) {
      return globalForDb.__llmCostAutopilotDb;
    }

    if (this.persistToDisk && fs.existsSync(DB_FILE_PATH)) {
      try {
        const raw = fs.readFileSync(DB_FILE_PATH, "utf-8");
        const parsed = JSON.parse(raw) as LocalDbPayload;
        globalForDb.__llmCostAutopilotDb = parsed;
        return parsed;
      } catch {
        // Fall through to re-seed if file is corrupted
      }
    }

    const seeded = createSeededDb();
    globalForDb.__llmCostAutopilotDb = seeded;
    this.save(seeded);
    return seeded;
  }

  private save(db: LocalDbPayload): void {
    globalForDb.__llmCostAutopilotDb = db;
    if (this.persistToDisk) {
      try {
        fs.writeFileSync(DB_FILE_PATH, JSON.stringify(db, null, 2), "utf-8");
      } catch {
        // Ignore read-only filesystem errors in ephemeral environments
      }
    }
  }

  async getPolicy(): Promise<RoutingPolicy> {
    return { ...this.load().policy };
  }

  async updatePolicy(patch: Partial<RoutingPolicy>): Promise<RoutingPolicy> {
    const db = this.load();
    db.policy = {
      ...db.policy,
      ...patch,
      id: "default",
      updatedAt: new Date().toISOString(),
    };
    const periodKey = getCurrentPeriodKey();
    if (db.budgets[periodKey]) {
      db.budgets[periodKey].limitUsd = db.policy.monthlyBudgetUsd;
    }
    this.save(db);
    return { ...db.policy };
  }

  async getBudgetState(periodKey: string, defaultLimitUsd: number): Promise<BudgetState> {
    const db = this.load();
    if (!db.budgets[periodKey]) {
      db.budgets[periodKey] = {
        periodKey,
        limitUsd: defaultLimitUsd,
        usedUsd: 0,
        requestCount: 0,
        updatedAt: new Date().toISOString(),
      };
      this.save(db);
    }
    return { ...db.budgets[periodKey] };
  }

  async incrementBudgetUsage(
    periodKey: string,
    limitUsd: number,
    costUsd: number
  ): Promise<BudgetState> {
    const db = this.load();
    const existing = db.budgets[periodKey] ?? {
      periodKey,
      limitUsd,
      usedUsd: 0,
      requestCount: 0,
      updatedAt: new Date().toISOString(),
    };
    const updated: BudgetState = {
      periodKey,
      limitUsd,
      usedUsd: Number((existing.usedUsd + costUsd).toFixed(8)),
      requestCount: existing.requestCount + 1,
      updatedAt: new Date().toISOString(),
    };
    db.budgets[periodKey] = updated;
    this.save(db);
    return { ...updated };
  }

  async resetBudget(periodKey: string, limitUsd: number): Promise<BudgetState> {
    const db = this.load();
    const reset: BudgetState = {
      periodKey,
      limitUsd,
      usedUsd: 0,
      requestCount: 0,
      updatedAt: new Date().toISOString(),
    };
    db.budgets[periodKey] = reset;
    this.save(db);
    return { ...reset };
  }

  async insertLog(log: Omit<RouterLog, "id" | "createdAt">): Promise<RouterLog> {
    const db = this.load();
    const entry: RouterLog = {
      ...log,
      id: crypto.randomUUID(),
      createdAt: new Date().toISOString(),
    };
    db.logs.push(entry);
    if (db.logs.length > 500) {
      db.logs = db.logs.slice(-500);
    }
    this.save(db);
    return { ...entry };
  }

  async getLogs(limit = 100): Promise<RouterLog[]> {
    const db = this.load();
    return [...db.logs].reverse().slice(0, limit);
  }

  async insertAlert(alert: Omit<AlertEvent, "id" | "createdAt">): Promise<AlertEvent> {
    const db = this.load();
    const entry: AlertEvent = {
      ...alert,
      id: crypto.randomUUID(),
      createdAt: new Date().toISOString(),
    };
    db.alerts.unshift(entry);
    if (db.alerts.length > 100) {
      db.alerts = db.alerts.slice(0, 100);
    }
    this.save(db);
    return { ...entry };
  }

  async getAlerts(limit = 30): Promise<AlertEvent[]> {
    const db = this.load();
    return db.alerts.slice(0, limit);
  }

  async reseedDemo(): Promise<void> {
    const seeded = createSeededDb();
    this.save(seeded);
  }
}
