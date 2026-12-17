import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type {
  AlertEvent,
  BudgetState,
  RouterLog,
  RoutingPolicy,
} from "@/types/router";
import { getDefaultPolicy } from "./local";
import type { StorageAdapter } from "./interface";

function mapPolicyRow(row: Record<string, unknown>): RoutingPolicy {
  return {
    id: String(row.id ?? "default"),
    monthlyBudgetUsd: Number(row.monthly_budget_usd ?? 100),
    softCapPct: Number(row.soft_cap_pct ?? 80),
    hardCapBehavior:
      row.hard_cap_behavior === "reject" ? "reject" : "cheap_only",
    difficultyThresholdMid: Number(row.difficulty_threshold_mid ?? 0.45),
    difficultyThresholdHigh: Number(row.difficulty_threshold_high ?? 0.78),
    routingMode:
      row.routing_mode === "llm_classifier" || row.routing_mode === "cascade"
        ? row.routing_mode
        : "heuristic",
    cascadeEnabled: Boolean(row.cascade_enabled ?? true),
    guardrailsEnabled: Boolean(row.guardrails_enabled ?? true),
    cheapModel: String(row.cheap_model ?? "gpt-4o-mini"),
    midModel: String(row.mid_model ?? "claude-3-5-haiku-latest"),
    expertModel: String(row.expert_model ?? "gpt-4.1"),
    rateLimitPerMinute: Number(row.rate_limit_per_minute ?? 60),
    updatedAt: String(row.updated_at ?? new Date().toISOString()),
  };
}

function mapBudgetRow(row: Record<string, unknown>): BudgetState {
  return {
    periodKey: String(row.period_key),
    limitUsd: Number(row.limit_usd),
    usedUsd: Number(row.used_usd),
    requestCount: Number(row.request_count ?? 0),
    updatedAt: String(row.updated_at ?? new Date().toISOString()),
  };
}

function mapLogRow(row: Record<string, unknown>): RouterLog {
  return {
    id: String(row.id),
    createdAt: String(row.created_at),
    queryPreview: String(row.query_preview),
    queryHash: String(row.query_hash),
    category: String(row.category ?? "general"),
    estimatedDifficulty: Number(row.estimated_difficulty),
    difficultyBand: row.difficulty_band as RouterLog["difficultyBand"],
    chosenModel: String(row.chosen_model),
    modelTier: row.model_tier as RouterLog["modelTier"],
    escalatedFrom: row.escalated_from ? String(row.escalated_from) : null,
    promptTokens: Number(row.prompt_tokens ?? 0),
    completionTokens: Number(row.completion_tokens ?? 0),
    totalTokens: Number(row.total_tokens ?? 0),
    costUsd: Number(row.cost_usd ?? 0),
    baselineCostUsd: Number(row.baseline_cost_usd ?? 0),
    latencyMs: Number(row.latency_ms ?? 0),
    qualityScore:
      row.quality_score !== null && row.quality_score !== undefined
        ? Number(row.quality_score)
        : null,
    budgetMode: (row.budget_mode as RouterLog["budgetMode"]) ?? "normal",
    status: (row.status as RouterLog["status"]) ?? "success",
    errorMessage: row.error_message ? String(row.error_message) : null,
  };
}

export class SupabaseStorageAdapter implements StorageAdapter {
  readonly mode = "supabase" as const;
  private client: SupabaseClient;

  constructor(url: string, key: string) {
    this.client = createClient(url, key, {
      auth: { persistSession: false },
    });
  }

  async getPolicy(): Promise<RoutingPolicy> {
    const { data, error } = await this.client
      .from("routing_policies")
      .select("*")
      .eq("id", "default")
      .maybeSingle();

    if (error || !data) {
      return getDefaultPolicy();
    }
    return mapPolicyRow(data as Record<string, unknown>);
  }

  async updatePolicy(patch: Partial<RoutingPolicy>): Promise<RoutingPolicy> {
    const current = await this.getPolicy();
    const merged = { ...current, ...patch };
    const payload = {
      id: "default",
      monthly_budget_usd: merged.monthlyBudgetUsd,
      soft_cap_pct: merged.softCapPct,
      hard_cap_behavior: merged.hardCapBehavior,
      difficulty_threshold_mid: merged.difficultyThresholdMid,
      difficulty_threshold_high: merged.difficultyThresholdHigh,
      routing_mode: merged.routingMode,
      cascade_enabled: merged.cascadeEnabled,
      guardrails_enabled: merged.guardrailsEnabled,
      cheap_model: merged.cheapModel,
      mid_model: merged.midModel,
      expert_model: merged.expertModel,
      rate_limit_per_minute: merged.rateLimitPerMinute,
      updated_at: new Date().toISOString(),
    };

    const { data, error } = await this.client
      .from("routing_policies")
      .upsert(payload)
      .select("*")
      .single();

    if (error || !data) {
      throw new Error(`Failed to update Supabase policy: ${error?.message}`);
    }
    return mapPolicyRow(data as Record<string, unknown>);
  }

  async getBudgetState(periodKey: string, defaultLimitUsd: number): Promise<BudgetState> {
    const { data } = await this.client
      .from("budget_state")
      .select("*")
      .eq("period_key", periodKey)
      .maybeSingle();

    if (data) {
      return mapBudgetRow(data as Record<string, unknown>);
    }

    const { data: inserted, error } = await this.client
      .from("budget_state")
      .upsert({
        period_key: periodKey,
        limit_usd: defaultLimitUsd,
        used_usd: 0,
        request_count: 0,
      })
      .select("*")
      .single();

    if (error || !inserted) {
      return {
        periodKey,
        limitUsd: defaultLimitUsd,
        usedUsd: 0,
        requestCount: 0,
        updatedAt: new Date().toISOString(),
      };
    }

    return mapBudgetRow(inserted as Record<string, unknown>);
  }

  async incrementBudgetUsage(
    periodKey: string,
    limitUsd: number,
    costUsd: number
  ): Promise<BudgetState> {
    const { data, error } = await this.client.rpc("increment_budget_usage", {
      p_period_key: periodKey,
      p_limit_usd: limitUsd,
      p_cost_usd: costUsd,
    });

    if (error || !data || !Array.isArray(data) || data.length === 0) {
      const current = await this.getBudgetState(periodKey, limitUsd);
      const nextUsed = Number((current.usedUsd + costUsd).toFixed(8));
      const { data: updated } = await this.client
        .from("budget_state")
        .upsert({
          period_key: periodKey,
          limit_usd: limitUsd,
          used_usd: nextUsed,
          request_count: current.requestCount + 1,
          updated_at: new Date().toISOString(),
        })
        .select("*")
        .single();
      return updated
        ? mapBudgetRow(updated as Record<string, unknown>)
        : { ...current, usedUsd: nextUsed, requestCount: current.requestCount + 1 };
    }

    return mapBudgetRow(data[0] as Record<string, unknown>);
  }

  async resetBudget(periodKey: string, limitUsd: number): Promise<BudgetState> {
    const { data, error } = await this.client
      .from("budget_state")
      .upsert({
        period_key: periodKey,
        limit_usd: limitUsd,
        used_usd: 0,
        request_count: 0,
        updated_at: new Date().toISOString(),
      })
      .select("*")
      .single();

    if (error || !data) {
      throw new Error(`Failed to reset Supabase budget: ${error?.message}`);
    }
    return mapBudgetRow(data as Record<string, unknown>);
  }

  async insertLog(log: Omit<RouterLog, "id" | "createdAt">): Promise<RouterLog> {
    const { data, error } = await this.client
      .from("router_logs")
      .insert({
        query_preview: log.queryPreview,
        query_hash: log.queryHash,
        category: log.category,
        estimated_difficulty: log.estimatedDifficulty,
        difficulty_band: log.difficultyBand,
        chosen_model: log.chosenModel,
        model_tier: log.modelTier,
        escalated_from: log.escalatedFrom,
        prompt_tokens: log.promptTokens,
        completion_tokens: log.completionTokens,
        total_tokens: log.totalTokens,
        cost_usd: log.costUsd,
        baseline_cost_usd: log.baselineCostUsd,
        latency_ms: log.latencyMs,
        quality_score: log.qualityScore,
        budget_mode: log.budgetMode,
        status: log.status,
        error_message: log.errorMessage,
      })
      .select("*")
      .single();

    if (error || !data) {
      throw new Error(`Failed to insert router_log: ${error?.message}`);
    }
    return mapLogRow(data as Record<string, unknown>);
  }

  async getLogs(limit = 100): Promise<RouterLog[]> {
    const { data, error } = await this.client
      .from("router_logs")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(limit);

    if (error || !data) {
      return [];
    }
    return data.map((row) => mapLogRow(row as Record<string, unknown>));
  }

  async insertAlert(alert: Omit<AlertEvent, "id" | "createdAt">): Promise<AlertEvent> {
    const { data, error } = await this.client
      .from("alerts")
      .insert({
        type: alert.type,
        severity: alert.severity,
        message: alert.message,
        metadata: alert.metadata ?? {},
      })
      .select("*")
      .single();

    if (error || !data) {
      throw new Error(`Failed to insert alert: ${error?.message}`);
    }

    const row = data as Record<string, unknown>;
    return {
      id: String(row.id),
      createdAt: String(row.created_at),
      type: row.type as AlertEvent["type"],
      severity: row.severity as AlertEvent["severity"],
      message: String(row.message),
      metadata: (row.metadata as Record<string, unknown>) ?? {},
    };
  }

  async getAlerts(limit = 30): Promise<AlertEvent[]> {
    const { data, error } = await this.client
      .from("alerts")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(limit);

    if (error || !data) {
      return [];
    }
    return data.map((row) => {
      const r = row as Record<string, unknown>;
      return {
        id: String(r.id),
        createdAt: String(r.created_at),
        type: r.type as AlertEvent["type"],
        severity: r.severity as AlertEvent["severity"],
        message: String(r.message),
        metadata: (r.metadata as Record<string, unknown>) ?? {},
      };
    });
  }
}
