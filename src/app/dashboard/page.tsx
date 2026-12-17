"use client";

import { useEffect, useState } from "react";
import {
  AlertTriangle,
  Bell,
  DollarSign,
  Flame,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  TrendingDown,
} from "lucide-react";
import { Navbar } from "@/components/Navbar";
import { CostQualityHeatmap } from "@/components/CostQualityHeatmap";
import { SpendCharts } from "@/components/SpendCharts";
import {
  BudgetModeBadge,
  DifficultyBadge,
  TierBadge,
} from "@/components/StatusBadge";
import type { AnalyticsSummary } from "@/types/router";

export default function DashboardPage() {
  const [data, setData] = useState<AnalyticsSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [actionBusy, setActionBusy] = useState(false);

  async function loadAnalytics() {
    setLoading(true);
    try {
      const res = await fetch("/api/analytics", { cache: "no-store" });
      if (res.ok) {
        setData((await res.json()) as AnalyticsSummary);
      }
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadAnalytics();
  }, []);

  async function triggerBudgetAction(
    action: "reset" | "simulate_soft_cap" | "simulate_hard_cap" | "reseed_demo"
  ) {
    setActionBusy(true);
    try {
      await fetch("/api/budget/reset", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action }),
      });
      await loadAnalytics();
    } finally {
      setActionBusy(false);
    }
  }

  const liveProviders = Boolean(
    data?.providersConfigured.openai || data?.providersConfigured.anthropic
  );

  return (
    <div className="min-h-screen bg-slate-950">
      <Navbar storageMode={data?.storageMode} liveProviders={liveProviders} />

      <main className="mx-auto max-w-7xl space-y-6 px-4 py-6 sm:px-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-xl font-bold text-white">
              Cost vs. Quality &amp; Budget Telemetry
            </h1>
            <p className="text-xs text-slate-400">
              Real-time savings analysis, routing heatmap, and automated budget guardrails
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={actionBusy}
              onClick={() => triggerBudgetAction("simulate_soft_cap")}
              className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-1.5 text-xs font-medium text-amber-300 transition hover:bg-amber-500/20 disabled:opacity-50"
            >
              Simulate Soft Cap (84%)
            </button>
            <button
              type="button"
              disabled={actionBusy}
              onClick={() => triggerBudgetAction("simulate_hard_cap")}
              className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-1.5 text-xs font-medium text-rose-300 transition hover:bg-rose-500/20 disabled:opacity-50"
            >
              Simulate Hard Cap (100%)
            </button>
            <button
              type="button"
              disabled={actionBusy}
              onClick={() => triggerBudgetAction("reset")}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-300 transition hover:bg-slate-800 disabled:opacity-50"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Reset Monthly Spend
            </button>
            {data?.storageMode === "local_demo" && (
              <button
                type="button"
                disabled={actionBusy}
                onClick={() => triggerBudgetAction("reseed_demo")}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-300 transition hover:bg-slate-800 disabled:opacity-50"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Reseed Demo
              </button>
            )}
          </div>
        </div>

        {loading && !data ? (
          <div className="rounded-xl border border-slate-800 bg-slate-900/40 p-12 text-center text-sm text-slate-400">
            Loading router analytics...
          </div>
        ) : data ? (
          <>
            {/* KPI Summary Cards */}
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-4">
                <div className="flex items-center justify-between text-xs text-slate-400">
                  <span>Cost Savings vs. All-Expert</span>
                  <TrendingDown className="h-4 w-4 text-emerald-400" />
                </div>
                <div className="mt-2 font-mono text-2xl font-bold text-emerald-400">
                  {data.totals.savingsPct.toFixed(1)}%
                </div>
                <div className="mt-1 font-mono text-xs text-slate-400">
                  Saved ${data.totals.totalSavedUsd.toFixed(5)} (Actual $
                  {data.totals.totalCostUsd.toFixed(5)} vs $
                  {data.totals.baselineCostUsd.toFixed(5)})
                </div>
              </div>

              <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-4">
                <div className="flex items-center justify-between text-xs text-slate-400">
                  <span>Monthly Budget Utilization</span>
                  <DollarSign className="h-4 w-4 text-cyan-400" />
                </div>
                <div className="mt-2 flex items-center gap-2">
                  <span className="font-mono text-2xl font-bold text-white">
                    {data.budget.utilizationPct}%
                  </span>
                  <BudgetModeBadge mode={data.budget.status} />
                </div>
                <div className="mt-1 font-mono text-xs text-slate-400">
                  ${data.budget.usedUsd.toFixed(4)} / $
                  {data.budget.limitUsd.toFixed(2)} ({data.budget.periodKey})
                </div>
              </div>

              <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-4">
                <div className="flex items-center justify-between text-xs text-slate-400">
                  <span>Estimated Quality Retention</span>
                  <ShieldCheck className="h-4 w-4 text-emerald-400" />
                </div>
                <div className="mt-2 font-mono text-2xl font-bold text-white">
                  {data.totals.avgQualityPct.toFixed(1)}%
                </div>
                <div className="mt-1 text-xs text-slate-400">
                  Avg latency {data.totals.avgLatencyMs}ms across{" "}
                  {data.totals.totalRequests} requests
                </div>
              </div>

              <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-4">
                <div className="flex items-center justify-between text-xs text-slate-400">
                  <span>Cascade Escalation Rate</span>
                  <Flame className="h-4 w-4 text-amber-400" />
                </div>
                <div className="mt-2 font-mono text-2xl font-bold text-white">
                  {data.totals.escalationRatePct.toFixed(1)}%
                </div>
                <div className="mt-1 text-xs text-slate-400">
                  Auto-upgrades cheap responses •{" "}
                  <span className="text-rose-300">
                    {data.totals.blockedRequests} blocked by guardrails
                  </span>
                </div>
              </div>
            </div>

            {/* Heatmap */}
            <CostQualityHeatmap cells={data.heatmap} />

            {/* Spend & Tier Charts */}
            <SpendCharts data={data} />

            {/* Alerts + Recent Logs */}
            <div className="grid gap-6 lg:grid-cols-12">
              <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-5 lg:col-span-4">
                <div className="mb-3 flex items-center gap-2">
                  <Bell className="h-4 w-4 text-amber-400" />
                  <h3 className="text-sm font-semibold text-white">
                    Budget &amp; Anomaly Alerts
                  </h3>
                </div>
                {data.alerts.length === 0 ? (
                  <p className="text-xs text-slate-500">
                    No alerts triggered yet. Simulate soft/hard caps above to test alerting.
                  </p>
                ) : (
                  <div className="max-h-96 space-y-2.5 overflow-y-auto pr-1">
                    {data.alerts.map((al) => (
                      <div
                        key={al.id}
                        className={`rounded-lg border p-3 text-xs ${
                          al.severity === "critical"
                            ? "border-rose-500/30 bg-rose-500/10 text-rose-200"
                            : al.severity === "warning"
                            ? "border-amber-500/30 bg-amber-500/10 text-amber-200"
                            : "border-slate-700 bg-slate-950/70 text-slate-300"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2 font-medium">
                          <span className="inline-flex items-center gap-1 uppercase tracking-wider text-[10px]">
                            <AlertTriangle className="h-3 w-3" />
                            {al.type.replace(/_/g, " ")}
                          </span>
                          <span className="text-[10px] opacity-70">
                            {new Date(al.createdAt).toLocaleTimeString()}
                          </span>
                        </div>
                        <p className="mt-1 leading-relaxed">{al.message}</p>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-5 lg:col-span-8">
                <h3 className="mb-3 text-sm font-semibold text-white">
                  Recent Router Telemetry Logs
                </h3>
                <div className="max-h-96 overflow-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="sticky top-0 bg-slate-900 text-[11px] uppercase text-slate-400">
                      <tr>
                        <th className="py-2 pr-3">Query</th>
                        <th className="py-2 pr-3">Diff</th>
                        <th className="py-2 pr-3">Routed Model</th>
                        <th className="py-2 pr-3">Cost</th>
                        <th className="py-2 pr-3">Quality</th>
                        <th className="py-2">Budget</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/70">
                      {data.recentLogs.map((log) => (
                        <tr key={log.id} className="hover:bg-slate-800/30">
                          <td className="max-w-xs truncate py-2.5 pr-3 text-slate-200">
                            {log.queryPreview}
                            {log.escalatedFrom && (
                              <span className="ml-1.5 rounded bg-cyan-500/15 px-1 py-0.5 text-[10px] text-cyan-300">
                                ↑ escalated
                              </span>
                            )}
                            {log.status === "blocked" && (
                              <span className="ml-1.5 rounded bg-rose-500/20 px-1 py-0.5 text-[10px] font-medium text-rose-300">
                                BLOCKED
                              </span>
                            )}
                          </td>
                          <td className="py-2.5 pr-3">
                            <div className="flex items-center gap-1.5">
                              <DifficultyBadge band={log.difficultyBand} />
                              <span className="font-mono text-[11px] text-slate-400">
                                {log.estimatedDifficulty.toFixed(2)}
                              </span>
                            </div>
                          </td>
                          <td className="py-2.5 pr-3">
                            {log.status === "blocked" ? (
                              <span className="rounded border border-rose-500/30 bg-rose-500/15 px-2 py-0.5 font-mono text-[11px] text-rose-300">
                                guardrail
                              </span>
                            ) : (
                              <div className="flex items-center gap-1.5">
                                <TierBadge tier={log.modelTier} />
                                <span className="font-mono text-[11px] text-slate-300">
                                  {log.chosenModel}
                                </span>
                              </div>
                            )}
                          </td>
                          <td className="py-2.5 pr-3 font-mono text-emerald-400">
                            ${log.costUsd.toFixed(5)}
                          </td>
                          <td className="py-2.5 pr-3 font-mono text-slate-300">
                            {log.qualityScore !== null
                              ? `${(log.qualityScore * 100).toFixed(0)}%`
                              : "—"}
                          </td>
                          <td className="py-2.5">
                            <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[10px] uppercase text-slate-300">
                              {log.budgetMode}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          </>
        ) : null}
      </main>
    </div>
  );
}
