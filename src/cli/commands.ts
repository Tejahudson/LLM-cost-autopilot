import { buildAnalyticsSummary } from "@/lib/analytics";
import { getCurrentPeriodKey } from "@/lib/pricing";
import { routeQuery, RouterGatewayError } from "@/lib/router-engine";
import type { StorageAdapter } from "@/lib/storage/interface";
import type {
  AnalyticsSummary,
  RouteQueryResponse,
  RoutingMode,
  RoutingPolicy,
} from "@/types/router";

export type CliSubcommand =
  | "chat"
  | "ask"
  | "status"
  | "policy"
  | "reset"
  | "help";

export interface ParsedCliArgs {
  command: CliSubcommand;
  query: string;
  context?: string;
  mode?: RoutingMode;
  mock: boolean;
  json: boolean;
  noColor: boolean;
  resetAction: "reset" | "simulate_soft_cap" | "simulate_hard_cap" | "reseed";
}

export interface CliResult<T = unknown> {
  exitCode: number;
  output: string;
  data?: T;
}

const VALID_MODES = new Set<RoutingMode>([
  "heuristic",
  "llm_classifier",
  "cascade",
]);

function makeColors(noColor: boolean) {
  const disabled = noColor || Boolean(process.env.NO_COLOR);
  const wrap = (code: string) => (text: string) =>
    disabled ? text : `\x1b[${code}m${text}\x1b[0m`;

  return {
    bold: wrap("1"),
    dim: wrap("2"),
    green: wrap("32"),
    cyan: wrap("36"),
    yellow: wrap("33"),
    red: wrap("31"),
    magenta: wrap("35"),
  };
}

export function parseCliArgs(argv: string[]): ParsedCliArgs {
  const parsed: ParsedCliArgs = {
    command: "chat",
    query: "",
    mock: false,
    json: false,
    noColor: false,
    resetAction: "reset",
  };

  const positionals: string[] = [];

  for (let i = 0; i < argv.length; i++) {
    // Strip cmd.exe/npm caret escaping artifacts (^ before space) on Windows without touching math like 2^3
    const arg = argv[i].replace(/\^(\s|$)/g, "$1").replace(/(^|\s)\^/g, "$1");
    if (arg === "--help" || arg === "-h") {
      parsed.command = "help";
      return parsed;
    }
    if (arg === "--mock") {
      parsed.mock = true;
      continue;
    }
    if (arg === "--json") {
      parsed.json = true;
      continue;
    }
    if (arg === "--no-color") {
      parsed.noColor = true;
      continue;
    }
    if (arg === "--soft-cap") {
      parsed.resetAction = "simulate_soft_cap";
      continue;
    }
    if (arg === "--hard-cap") {
      parsed.resetAction = "simulate_hard_cap";
      continue;
    }
    if (arg === "--reseed") {
      parsed.resetAction = "reseed";
      continue;
    }
    if (arg === "--mode" && i + 1 < argv.length) {
      const candidate = argv[++i] as RoutingMode;
      if (VALID_MODES.has(candidate)) {
        parsed.mode = candidate;
      }
      continue;
    }
    if (arg === "--context" && i + 1 < argv.length) {
      parsed.context = argv[++i];
      continue;
    }
    positionals.push(arg);
  }

  if (positionals.length === 0) {
    parsed.command = "chat";
    return parsed;
  }

  const first = positionals[0].toLowerCase();
  if (
    first === "ask" ||
    first === "status" ||
    first === "policy" ||
    first === "reset" ||
    first === "chat" ||
    first === "help"
  ) {
    parsed.command = first;
    parsed.query = positionals.slice(1).join(" ").trim();
  } else {
    parsed.command = "ask";
    parsed.query = positionals.join(" ").trim();
  }

  return parsed;
}

export function formatHelp(noColor = false): string {
  const c = makeColors(noColor);
  return [
    c.bold("LLM Cost Autopilot CLI"),
    "Route queries, inspect cost vs. quality telemetry, and enforce budgets from your terminal.",
    "",
    c.cyan("USAGE:"),
    "  npm run cli                                  Start interactive REPL",
    '  npm run cli -- ask "What is 2 + 2?"          Route a single prompt',
    "  npm run cli -- status                        Show monthly spend, savings & alerts",
    "  npm run cli -- policy                        Show active routing & budget policy",
    "  npm run cli -- reset                         Reset monthly budget usage to $0",
    "",
    c.cyan("OPTIONS:"),
    "  --mode <heuristic|llm_classifier|cascade>    Override routing strategy",
    '  --context "<text>"                           Optional prompt context',
    "  --mock                                       Force simulated LLM mode",
    "  --json                                       Output machine-readable JSON",
    "  --soft-cap | --hard-cap | --reseed           Simulate budget states with reset",
    "  --no-color                                   Disable ANSI colors",
    "",
    c.cyan("REPL COMMANDS:"),
    "  /status  /policy  /mode <strategy>  /mock <on|off>  /reset  /help  /exit",
  ].join("\n");
}

export function formatRouteResponse(
  res: RouteQueryResponse,
  noColor = false
): string {
  const c = makeColors(noColor);
  const tierColor =
    res.decision.selectedTier === "cheap"
      ? c.green
      : res.decision.selectedTier === "mid"
      ? c.cyan
      : c.magenta;

  const lines: string[] = [
    `${c.bold("Route:")} ${tierColor(res.decision.selectedTier.toUpperCase())} ${c.bold(res.decision.chosenModel)} ${c.dim(`(${res.decision.providerUsed})`)}`,
    `${c.bold("Score:")} ${res.decision.estimatedDifficulty.toFixed(2)} (${res.decision.difficultyBand} • ${res.decision.category})`,
    `${c.bold("Cost:")}  $${res.usage.costUsd.toFixed(6)} ${c.dim(`(saved $${res.usage.savedUsd.toFixed(6)} vs expert baseline)`)} • ${res.usage.totalTokens} tok • ${res.usage.latencyMs}ms`,
    `${c.bold("Budget:")} $${res.budget.usedUsd.toFixed(4)} / $${res.budget.limitUsd.toFixed(2)} (${res.budget.utilizationPct}% • ${res.decision.budgetMode})`,
  ];

  if (res.decision.escalatedFrom) {
    lines.push(
      c.cyan(
        `Escalated: ${res.decision.escalatedFrom} -> ${res.decision.chosenModel}`
      )
    );
  }
  if (res.decision.fallbackFrom) {
    lines.push(
      c.yellow(
        `Fallback: ${res.decision.fallbackFrom} -> ${res.decision.chosenModel}`
      )
    );
  }
  if (res.decision.guardrail.redactions > 0) {
    lines.push(
      c.yellow(
        `Guardrail scrubbed ${res.decision.guardrail.redactions} PII/key item(s).`
      )
    );
  }
  if (res.decision.guardrail.blocked) {
    lines.push(
      c.red(
        `Output blocked by guardrails (${res.decision.guardrail.categories.join(", ")}).`
      )
    );
  }

  for (const al of res.alertsTriggered) {
    lines.push(c.yellow(`[ALERT ${al.type}] ${al.message}`));
  }

  lines.push("", c.bold("Answer:"), res.answer);
  return lines.join("\n");
}

export function formatStatusReport(
  summary: AnalyticsSummary,
  noColor = false
): string {
  const c = makeColors(noColor);
  const barWidth = 24;
  const filled = Math.min(
    barWidth,
    Math.round((summary.budget.utilizationPct / 100) * barWidth)
  );
  const bar = `[${"#".repeat(filled)}${"-".repeat(barWidth - filled)}]`;

  const lines: string[] = [
    c.bold("LLM Cost Autopilot — Status"),
    `${c.dim("Storage:")} ${summary.storageMode}   ${c.dim("OpenAI:")} ${summary.providersConfigured.openai ? "live" : "mock"}   ${c.dim("Anthropic:")} ${summary.providersConfigured.anthropic ? "live" : "mock"}`,
    "",
    `${c.bold("Budget")} (${summary.budget.periodKey}): ${bar} ${summary.budget.utilizationPct}% (${summary.budget.status})`,
    `  Used $${summary.budget.usedUsd.toFixed(4)} / $${summary.budget.limitUsd.toFixed(2)} (${summary.budget.requestCount} calls)`,
    "",
    c.bold("Savings & Safety:"),
    `  Savings: ${c.green(`${summary.totals.savingsPct.toFixed(1)}%`)} ($${summary.totals.totalSavedUsd.toFixed(5)} saved vs $${summary.totals.baselineCostUsd.toFixed(5)} baseline)`,
    `  Avg Quality: ${summary.totals.avgQualityPct.toFixed(1)}%   Avg Latency: ${summary.totals.avgLatencyMs}ms   Blocked by Guardrails: ${summary.totals.blockedRequests}`,
    "",
    c.bold("Tier Distribution:"),
    ...summary.tierDistribution.map(
      (t) =>
        `  ${t.tier.padEnd(7)} ${String(t.count).padStart(3)} reqs (${String(t.pct).padStart(5)}%)  $${t.costUsd.toFixed(5)}`
    ),
  ];

  if (summary.alerts.length > 0) {
    lines.push("", c.bold("Recent Alerts:"));
    for (const al of summary.alerts.slice(0, 5)) {
      lines.push(`  • [${al.severity.toUpperCase()}] ${al.message}`);
    }
  }

  return lines.join("\n");
}

export function formatPolicyReport(
  policy: RoutingPolicy,
  noColor = false
): string {
  const c = makeColors(noColor);
  return [
    c.bold("Active Autopilot Policy"),
    `  Monthly Budget:      $${policy.monthlyBudgetUsd.toFixed(2)} (Soft cap: ${policy.softCapPct}%, Hard cap: ${policy.hardCapBehavior})`,
    `  Routing Mode:        ${policy.routingMode} (Cascade: ${policy.cascadeEnabled ? "on" : "off"})`,
    `  Thresholds:          mid >= ${policy.difficultyThresholdMid}, expert >= ${policy.difficultyThresholdHigh}`,
    `  Safety Guardrails:   ${policy.guardrailsEnabled ? c.green("enabled") : c.yellow("disabled")}`,
    `  Rate Limit:          ${policy.rateLimitPerMinute} req/min`,
    `  Tier Models:         cheap=${policy.cheapModel} | mid=${policy.midModel} | expert=${policy.expertModel}`,
  ].join("\n");
}

export async function runAskCommand(
  params: {
    query: string;
    context?: string;
    mode?: RoutingMode;
    mock?: boolean;
    json?: boolean;
    noColor?: boolean;
    userId?: string;
  },
  storage: StorageAdapter
): Promise<CliResult<RouteQueryResponse>> {
  const c = makeColors(Boolean(params.noColor));
  try {
    const res = await routeQuery(
      {
        query: params.query,
        context: params.context,
        forceMode: params.mode,
        simulateMock: params.mock,
        userId: params.userId ?? "cli-user",
      },
      storage
    );
    return {
      exitCode: 0,
      output: params.json
        ? JSON.stringify(res, null, 2)
        : formatRouteResponse(res, Boolean(params.noColor)),
      data: res,
    };
  } catch (err) {
    if (err instanceof RouterGatewayError) {
      const payload = {
        error: err.message,
        code: err.code,
        statusCode: err.statusCode,
        ...(err.details ? { details: err.details } : {}),
      };
      return {
        exitCode: 1,
        output: params.json
          ? JSON.stringify(payload, null, 2)
          : c.red(`[${err.code} HTTP ${err.statusCode}] ${err.message}`),
      };
    }
    const msg = err instanceof Error ? err.message : "Unexpected CLI error";
    return {
      exitCode: 1,
      output: params.json ? JSON.stringify({ error: msg }) : c.red(msg),
    };
  }
}

export async function runStatusCommand(
  storage: StorageAdapter,
  options?: { json?: boolean; noColor?: boolean }
): Promise<CliResult<AnalyticsSummary>> {
  const summary = await buildAnalyticsSummary(storage);
  return {
    exitCode: 0,
    output: options?.json
      ? JSON.stringify(summary, null, 2)
      : formatStatusReport(summary, Boolean(options?.noColor)),
    data: summary,
  };
}

export async function runPolicyCommand(
  storage: StorageAdapter,
  options?: { json?: boolean; noColor?: boolean }
): Promise<CliResult<RoutingPolicy>> {
  const policy = await storage.getPolicy();
  return {
    exitCode: 0,
    output: options?.json
      ? JSON.stringify(policy, null, 2)
      : formatPolicyReport(policy, Boolean(options?.noColor)),
    data: policy,
  };
}

export async function runResetCommand(
  storage: StorageAdapter,
  action: ParsedCliArgs["resetAction"],
  options?: { json?: boolean; noColor?: boolean }
): Promise<CliResult> {
  const c = makeColors(Boolean(options?.noColor));
  const policy = await storage.getPolicy();
  const periodKey = getCurrentPeriodKey();

  if (action === "reseed" && storage.reseedDemo) {
    await storage.reseedDemo();
    const budget = await storage.getBudgetState(periodKey, policy.monthlyBudgetUsd);
    return {
      exitCode: 0,
      output: options?.json
        ? JSON.stringify({ status: "reseeded", budget }, null, 2)
        : c.green("Demo database reseeded."),
      data: budget,
    };
  }

  if (action === "simulate_soft_cap") {
    await storage.resetBudget(periodKey, policy.monthlyBudgetUsd);
    const amount = Number(
      ((policy.monthlyBudgetUsd * (policy.softCapPct + 4)) / 100).toFixed(4)
    );
    const budget = await storage.incrementBudgetUsage(
      periodKey,
      policy.monthlyBudgetUsd,
      amount
    );
    return {
      exitCode: 0,
      output: options?.json
        ? JSON.stringify({ status: "simulated_soft_cap", budget }, null, 2)
        : c.yellow(`Simulated soft cap: used $${budget.usedUsd.toFixed(2)} / $${budget.limitUsd.toFixed(2)}.`),
      data: budget,
    };
  }

  if (action === "simulate_hard_cap") {
    await storage.resetBudget(periodKey, policy.monthlyBudgetUsd);
    const budget = await storage.incrementBudgetUsage(
      periodKey,
      policy.monthlyBudgetUsd,
      policy.monthlyBudgetUsd
    );
    return {
      exitCode: 0,
      output: options?.json
        ? JSON.stringify({ status: "simulated_hard_cap", budget }, null, 2)
        : c.red(`Simulated 100% hard cap ($${budget.limitUsd.toFixed(2)}).`),
      data: budget,
    };
  }

  const budget = await storage.resetBudget(periodKey, policy.monthlyBudgetUsd);
  return {
    exitCode: 0,
    output: options?.json
      ? JSON.stringify({ status: "reset", budget }, null, 2)
      : c.green(`Reset budget for ${periodKey} to $0.00 / $${budget.limitUsd.toFixed(2)}.`),
    data: budget,
  };
}
