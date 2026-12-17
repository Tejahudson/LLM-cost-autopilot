# LLM Cost Autopilot — Model Router with Budgets

An intelligent LLM API gateway built with **Next.js (App Router, TypeScript)**, **Supabase Postgres**, and **OpenAI / Anthropic** adapters (with a zero-config **Local Demo Mode**). It minimizes API spend while preserving output quality by routing queries across `cheap`, `mid`, and `expert` model tiers based on estimated query difficulty and real-time monthly budget constraints.

## Architecture

```mermaid
flowchart TD
    Client["Client / Playground UI"] --> API["Next.js App Router<br/>POST /api/route-query"]

    subgraph Gateway["Autopilot Routing & Budget Engine"]
        API --> Rate["Sliding-Window Rate Limiter<br/>checkRateLimit()"]
        Rate --> GuardIn["Input Safety Guardrail<br/>Jailbreak + Illegal Intent + Moderation"]
        GuardIn -->|Blocked| BlockIn["HTTP 403 GUARDRAIL_BLOCKED ($0 spend)"]
        GuardIn -->|Allowed| Budget["Budget Policy Gate<br/>evaluateBudgetPolicy()"]
        Budget -->|Hard cap + reject| Reject["HTTP 429 BUDGET_EXCEEDED"]
        Budget -->|Normal / Throttled / Cheap-Only| Diff["Difficulty Estimator<br/>Heuristic ($0) or LLM Classifier"]
        Policy[("Routing Policy & Pricing Catalog<br/>Thresholds, Tiers, Token Rates")] --> Budget
        Policy --> Diff
        Diff --> Select["Tier Selector<br/>Cheap / Mid / Expert"]
    end

    subgraph Providers["Unified Model Adapter & Fallbacks"]
        Select --> Invoke["invokeModel()"]
        Invoke -->|OPENAI_API_KEY set| OpenAI["OpenAI SDK<br/>gpt-4o-mini / gpt-4o / gpt-4.1"]
        Invoke -->|ANTHROPIC_API_KEY set| Anthropic["Anthropic SDK<br/>Claude 3.5 Haiku / 3.7 Sonnet"]
        Invoke -->|No key / Simulate mode| Mock["Simulated LLM Engine<br/>Tiered Latency & Quality"]
        OpenAI & Anthropic & Mock --> Cascade{"Cascade Escalation<br/>Low-confidence check"}
        Cascade -->|Hedging / too short & budget allows| Upgrade["Escalate to Mid / Expert Tier"]
        Upgrade --> Invoke
        Invoke -->|Provider error| Fallback["Auto Tier Fallback + Alert"]
        Fallback --> Invoke
    end

    subgraph Persistence["Dual-Mode Storage & Telemetry"]
        Cascade -->|Pass| GuardOut["Output Moderation & PII/Key Scrubber"]
        GuardOut --> Log["Compute Exact Cost vs. Expert Baseline"]
        Log --> Store{"Storage Adapter"}
        Store -->|Env configured| Supa[("Supabase Postgres<br/>Atomic increment_budget_usage RPC")]
        Store -->|Zero-config demo| Local[("Local Demo Store<br/>.router-demo-db.json")]
        Log -->|Soft/Hard cap crossed| Alerts["Alerts & Optional Webhook"]
    end

    subgraph Dashboard["Built-In Ops UI"]
        Store --> UI["/dashboard & /policies<br/>3x3 Cost vs. Quality Heatmap, Spend Charts, Live Policy Editor"]
    end
```

## Key Features

- **Difficulty-Aware Model Routing** (`src/lib/difficulty.ts`, `src/lib/router-engine.ts`):
  - **Fast Heuristic Scorer** ($0 overhead) using lexical cues, syntax/code density, and prompt structure.
  - **LLM Complexity Classifier** (optional cheap-model complexity scoring).
  - **Cascade Escalation Mode** (tries cheap tier first and auto-escalates on low-confidence/hedging responses).
- **Real-Time Budget Guardrails** (`src/lib/budget.ts`):
  - **Soft Cap Auto-Throttling** (tightens routing thresholds once utilization crosses e.g. 80%).
  - **Hard Cap Enforcement** (graceful `cheap_only` degradation or strict HTTP `429` cutoff).
  - **Atomic Monthly Spend Tracking** via Supabase Postgres RPC `increment_budget_usage` (`supabase/schema.sql`), plus sliding-window rate limiting and optional webhook alerts (`ALERT_WEBHOOK_URL`).
- **Safety, Jailbreak & PII Guardrails** (`src/lib/guardrails.ts`):
  - **Pre-Model Input Filtering ($0 spend on blocked requests)**: Blocks instruction-override jailbreaks, developer/DAN mode prompts, token injections, illegal/harmful requests, and flags via OpenAI's Moderation API (`omni-moderation-latest`) when configured.
  - **Hardened System Prompts & Output Scrubbing**: Instructs models to refuse rule overrides, moderates outputs, and automatically redacts leaked API keys, credit cards, SSNs, and emails.
- **Built-in Ops & Analytics UI & Terminal CLI**:
  - **Router Playground (`/`)**: Live prompt testing, preset Easy/Medium/Hard batches, and step-by-step routing decision trace.
  - **Cost vs. Quality Dashboard (`/dashboard`)**: 3×3 Cost vs. Quality Heatmap, Cumulative Spend vs. All-Expert Baseline chart, tier distribution, alerts feed, and 1-click soft/hard cap simulation.
  - **Budgets & Policies (`/policies`)**: Live configuration of monthly budget, soft/hard caps, thresholds, and model tier mappings.
  - **Standalone Terminal CLI (`src/cli/`)**: Interactive REPL and one-shot terminal commands (`ask`, `status`, `policy`, `reset`) sharing the same `.env.local` keys and storage adapter.

## Quick Start (Local Demo Mode)

The app runs out of the box without external API keys or Supabase setup using a seeded local demo store and realistic simulated LLM responses.

```bash
npm install
npm run dev
```

Open `http://localhost:3000`, or use the standalone **Terminal CLI** directly without a browser:

```bash
# Interactive terminal REPL
npm run cli

# One-shot commands
npm run cli -- ask "What is 144 / 12?"
npm run cli -- ask "Compare Redis INCRBY vs Postgres locks" --mode cascade
npm run cli -- status
npm run cli -- policy
npm run cli -- reset
```

## Connecting Supabase & Live LLM Providers

1. Copy `.env.example` to `.env.local`:
   - Set `OPENAI_API_KEY` and/or `ANTHROPIC_API_KEY` for live model calls.
   - Set `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, and `SUPABASE_SERVICE_ROLE_KEY` for Postgres persistence.
   - Optionally set `ROUTER_API_KEY` to protect `POST /api/route-query` with `x-api-key` or `Authorization: Bearer <key>`.
2. Run [`supabase/schema.sql`](supabase/schema.sql) in your Supabase SQL Editor to create `routing_policies`, `budget_state`, `router_logs`, `alerts`, and the `increment_budget_usage` RPC.

## Scripts

- `npm run cli` — Start the interactive Terminal CLI REPL (or pass `ask`, `status`, `policy`, `reset`).
- `npm run cli:build` — Compile the standalone CLI bundle to `.cli-dist/`.
- `npm test` — Run unit and integration tests (`node --test`).
- `npm run lint` — Run Next.js ESLint checks.
- `npm run build` — Create production build.
