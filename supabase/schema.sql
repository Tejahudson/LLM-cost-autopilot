-- LLM Cost Autopilot (Model Router with Budgets) - Supabase Schema
-- Run this in your Supabase SQL Editor to enable Postgres persistence.

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 1. Routing & Budget Policy Configuration (single active row 'default')
CREATE TABLE IF NOT EXISTS routing_policies (
  id TEXT PRIMARY KEY DEFAULT 'default',
  monthly_budget_usd NUMERIC(12, 6) NOT NULL DEFAULT 100.00,
  soft_cap_pct NUMERIC(5, 2) NOT NULL DEFAULT 80.00,
  hard_cap_behavior TEXT NOT NULL DEFAULT 'cheap_only' CHECK (hard_cap_behavior IN ('cheap_only', 'reject')),
  difficulty_threshold_mid NUMERIC(4, 3) NOT NULL DEFAULT 0.450,
  difficulty_threshold_high NUMERIC(4, 3) NOT NULL DEFAULT 0.780,
  routing_mode TEXT NOT NULL DEFAULT 'heuristic' CHECK (routing_mode IN ('heuristic', 'llm_classifier', 'cascade')),
  cascade_enabled BOOLEAN NOT NULL DEFAULT true,
  guardrails_enabled BOOLEAN NOT NULL DEFAULT true,
  cheap_model TEXT NOT NULL DEFAULT 'gpt-4o-mini',
  mid_model TEXT NOT NULL DEFAULT 'claude-3-5-haiku-latest',
  expert_model TEXT NOT NULL DEFAULT 'gpt-4.1',
  rate_limit_per_minute INTEGER NOT NULL DEFAULT 60,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. Monthly Budget Ledger
CREATE TABLE IF NOT EXISTS budget_state (
  period_key TEXT PRIMARY KEY, -- Format: YYYY-MM
  limit_usd NUMERIC(12, 6) NOT NULL DEFAULT 100.00,
  used_usd NUMERIC(12, 6) NOT NULL DEFAULT 0.00,
  request_count INTEGER NOT NULL DEFAULT 0,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. Per-Request Router Telemetry Logs
CREATE TABLE IF NOT EXISTS router_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  query_preview TEXT NOT NULL,
  query_hash TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'general',
  estimated_difficulty NUMERIC(4, 3) NOT NULL,
  difficulty_band TEXT NOT NULL CHECK (difficulty_band IN ('easy', 'medium', 'hard')),
  chosen_model TEXT NOT NULL,
  model_tier TEXT NOT NULL CHECK (model_tier IN ('cheap', 'mid', 'expert')),
  escalated_from TEXT,
  prompt_tokens INTEGER NOT NULL DEFAULT 0,
  completion_tokens INTEGER NOT NULL DEFAULT 0,
  total_tokens INTEGER NOT NULL DEFAULT 0,
  cost_usd NUMERIC(12, 8) NOT NULL DEFAULT 0,
  baseline_cost_usd NUMERIC(12, 8) NOT NULL DEFAULT 0,
  latency_ms INTEGER NOT NULL DEFAULT 0,
  quality_score NUMERIC(4, 3),
  budget_mode TEXT NOT NULL DEFAULT 'normal' CHECK (budget_mode IN ('normal', 'throttled', 'capped')),
  status TEXT NOT NULL DEFAULT 'success' CHECK (status IN ('success', 'fallback', 'rejected', 'blocked', 'error')),
  error_message TEXT
);

CREATE INDEX IF NOT EXISTS idx_router_logs_created_at ON router_logs (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_router_logs_tier ON router_logs (model_tier, difficulty_band);

-- 4. Operational Alerts (budget warnings, cap hits, provider fallbacks)
CREATE TABLE IF NOT EXISTS alerts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  type TEXT NOT NULL,
  severity TEXT NOT NULL CHECK (severity IN ('info', 'warning', 'critical')),
  message TEXT NOT NULL,
  metadata JSONB DEFAULT '{}'::jsonb
);

CREATE INDEX IF NOT EXISTS idx_alerts_created_at ON alerts (created_at DESC);

-- 5. Atomic Budget Increment RPC (prevents race conditions across serverless invocations)
CREATE OR REPLACE FUNCTION increment_budget_usage(
  p_period_key TEXT,
  p_limit_usd NUMERIC,
  p_cost_usd NUMERIC
)
RETURNS TABLE (
  period_key TEXT,
  limit_usd NUMERIC,
  used_usd NUMERIC,
  request_count INTEGER,
  updated_at TIMESTAMPTZ
)
LANGUAGE plpgsql
AS $$
BEGIN
  INSERT INTO budget_state (period_key, limit_usd, used_usd, request_count, updated_at)
  VALUES (p_period_key, p_limit_usd, p_cost_usd, 1, NOW())
  ON CONFLICT (budget_state.period_key) DO UPDATE
  SET
    limit_usd = p_limit_usd,
    used_usd = budget_state.used_usd + p_cost_usd,
    request_count = budget_state.request_count + 1,
    updated_at = NOW();

  RETURN QUERY
  SELECT b.period_key, b.limit_usd, b.used_usd, b.request_count, b.updated_at
  FROM budget_state b
  WHERE b.period_key = p_period_key;
END;
$$;

-- Seed default policy row
INSERT INTO routing_policies (id)
VALUES ('default')
ON CONFLICT (id) DO NOTHING;
