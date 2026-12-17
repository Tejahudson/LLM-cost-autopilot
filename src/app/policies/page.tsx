"use client";

import { useEffect, useState } from "react";
import { CheckCircle2, Save, SlidersHorizontal } from "lucide-react";
import { Navbar } from "@/components/Navbar";
import type { ModelPricingSpec, RoutingPolicy } from "@/types/router";

export default function PoliciesPage() {
  const [policy, setPolicy] = useState<RoutingPolicy | null>(null);
  const [catalog, setCatalog] = useState<ModelPricingSpec[]>([]);
  const [storageMode, setStorageMode] = useState<"supabase" | "local_demo">("local_demo");
  const [saving, setSaving] = useState(false);
  const [savedBanner, setSavedBanner] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    async function load() {
      const res = await fetch("/api/policies", { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        setPolicy(data.policy as RoutingPolicy);
        setCatalog(data.catalog as ModelPricingSpec[]);
        setStorageMode(data.storageMode);
      }
    }
    void load();
  }, []);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!policy) return;
    setSaving(true);
    setError(null);
    setSavedBanner(false);
    try {
      const res = await fetch("/api/policies", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(policy),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Failed to update policy");
      } else {
        setPolicy(data.policy as RoutingPolicy);
        setSavedBanner(true);
      }
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="min-h-screen bg-slate-950">
      <Navbar storageMode={storageMode} />

      <main className="mx-auto max-w-5xl space-y-6 px-4 py-6 sm:px-6">
        <div className="flex items-center gap-3">
          <SlidersHorizontal className="h-5 w-5 text-emerald-400" />
          <div>
            <h1 className="text-xl font-bold text-white">
              Budget Guardrails &amp; Routing Policy
            </h1>
            <p className="text-xs text-slate-400">
              Configure spending caps, difficulty thresholds, cascade rules, and model tiers without code changes
            </p>
          </div>
        </div>

        {!policy ? (
          <div className="rounded-xl border border-slate-800 bg-slate-900/40 p-10 text-center text-sm text-slate-400">
            Loading policy configuration...
          </div>
        ) : (
          <form onSubmit={handleSave} className="space-y-6">
            <div className="grid gap-6 md:grid-cols-2">
              {/* Budget Controls */}
              <section className="space-y-4 rounded-xl border border-slate-800 bg-slate-900/60 p-5">
                <h2 className="text-sm font-semibold text-white">
                  Monthly Budget &amp; Rate Limits
                </h2>

                <div>
                  <label className="mb-1 block text-xs text-slate-300">
                    Monthly Budget Limit (USD)
                  </label>
                  <input
                    type="number"
                    step="0.5"
                    min="0.01"
                    value={policy.monthlyBudgetUsd}
                    onChange={(e) =>
                      setPolicy({
                        ...policy,
                        monthlyBudgetUsd: Number(e.target.value),
                      })
                    }
                    className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 font-mono text-sm text-white focus:border-emerald-500 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs text-slate-300">
                    Soft-Cap Auto-Throttle Threshold ({policy.softCapPct}%)
                  </label>
                  <input
                    type="range"
                    min="50"
                    max="95"
                    value={policy.softCapPct}
                    onChange={(e) =>
                      setPolicy({ ...policy, softCapPct: Number(e.target.value) })
                    }
                    className="w-full accent-emerald-500"
                  />
                  <p className="mt-1 text-[11px] text-slate-400">
                    Once spend exceeds {policy.softCapPct}%, thresholds tighten automatically to preserve budget.
                  </p>
                </div>

                <div>
                  <label className="mb-1 block text-xs text-slate-300">
                    Hard Cap Behavior (at 100% Budget)
                  </label>
                  <select
                    value={policy.hardCapBehavior}
                    onChange={(e) =>
                      setPolicy({
                        ...policy,
                        hardCapBehavior: e.target.value as RoutingPolicy["hardCapBehavior"],
                      })
                    }
                    className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-slate-200 focus:border-emerald-500 focus:outline-none"
                  >
                    <option value="cheap_only">
                      Graceful Degradation: Force Cheap Model Only
                    </option>
                    <option value="reject">
                      Strict Cutoff: Reject Requests with HTTP 429
                    </option>
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-xs text-slate-300">
                    Anti-Abuse Rate Limit (Requests / Minute)
                  </label>
                  <input
                    type="number"
                    min="1"
                    value={policy.rateLimitPerMinute}
                    onChange={(e) =>
                      setPolicy({
                        ...policy,
                        rateLimitPerMinute: Number(e.target.value),
                      })
                    }
                    className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 font-mono text-sm text-white focus:border-emerald-500 focus:outline-none"
                  />
                </div>
              </section>

              {/* Routing Thresholds & Strategy */}
              <section className="space-y-4 rounded-xl border border-slate-800 bg-slate-900/60 p-5">
                <h2 className="text-sm font-semibold text-white">
                  Difficulty Thresholds &amp; Cascade
                </h2>

                <div>
                  <label className="mb-1 block text-xs text-slate-300">
                    Default Routing Strategy
                  </label>
                  <select
                    value={policy.routingMode}
                    onChange={(e) =>
                      setPolicy({
                        ...policy,
                        routingMode: e.target.value as RoutingPolicy["routingMode"],
                      })
                    }
                    className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-slate-200 focus:border-emerald-500 focus:outline-none"
                  >
                    <option value="heuristic">Fast Heuristic Scorer ($0 overhead)</option>
                    <option value="llm_classifier">LLM Complexity Classifier</option>
                    <option value="cascade">Cascade Mode (Cheap First + Escalate)</option>
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-xs text-slate-300">
                    Mid-Tier Difficulty Cutoff ({policy.difficultyThresholdMid})
                  </label>
                  <input
                    type="range"
                    min="0.2"
                    max="0.7"
                    step="0.01"
                    value={policy.difficultyThresholdMid}
                    onChange={(e) =>
                      setPolicy({
                        ...policy,
                        difficultyThresholdMid: Number(e.target.value),
                      })
                    }
                    className="w-full accent-sky-500"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs text-slate-300">
                    Expert-Tier Difficulty Cutoff ({policy.difficultyThresholdHigh})
                  </label>
                  <input
                    type="range"
                    min="0.5"
                    max="0.95"
                    step="0.01"
                    value={policy.difficultyThresholdHigh}
                    onChange={(e) =>
                      setPolicy({
                        ...policy,
                        difficultyThresholdHigh: Number(e.target.value),
                      })
                    }
                    className="w-full accent-violet-500"
                  />
                </div>

                <label className="flex cursor-pointer items-start gap-2.5 rounded-lg border border-slate-800 bg-slate-950/70 p-3 text-xs text-slate-300">
                  <input
                    type="checkbox"
                    checked={policy.cascadeEnabled}
                    onChange={(e) =>
                      setPolicy({ ...policy, cascadeEnabled: e.target.checked })
                    }
                    className="mt-0.5 h-4 w-4 rounded border-slate-600 bg-slate-900 text-emerald-500"
                  />
                  <div>
                    <div className="font-medium text-white">
                      Enable Automatic Confidence Escalation
                    </div>
                    <p className="mt-0.5 text-[11px] text-slate-400">
                      If a cheap-tier response contains hedging or falls short on a hard prompt, escalate automatically unless hard-capped.
                    </p>
                  </div>
                </label>

                <label className="flex cursor-pointer items-start gap-2.5 rounded-lg border border-slate-800 bg-slate-950/70 p-3 text-xs text-slate-300">
                  <input
                    type="checkbox"
                    checked={policy.guardrailsEnabled}
                    onChange={(e) =>
                      setPolicy({ ...policy, guardrailsEnabled: e.target.checked })
                    }
                    className="mt-0.5 h-4 w-4 rounded border-slate-600 bg-slate-900 text-emerald-500"
                  />
                  <div>
                    <div className="font-medium text-white">
                      Enable Safety, Jailbreak &amp; PII Guardrails
                    </div>
                    <p className="mt-0.5 text-[11px] text-slate-400">
                      Blocks jailbreaks and illegal requests pre-model ($0 spent), moderates outputs, and scrubs leaked PII/API keys.
                    </p>
                  </div>
                </label>
              </section>
            </div>

            {/* Tier Model Mappings */}
            <section className="space-y-4 rounded-xl border border-slate-800 bg-slate-900/60 p-5">
              <h2 className="text-sm font-semibold text-white">
                Model Tier Assignments &amp; Token Pricing
              </h2>

              <div className="grid gap-4 md:grid-cols-3">
                {(
                  [
                    { field: "cheapModel", label: "Cheap Tier Model", tier: "cheap" },
                    { field: "midModel", label: "Mid Tier Model", tier: "mid" },
                    { field: "expertModel", label: "Expert Tier Model", tier: "expert" },
                  ] as const
                ).map(({ field, label, tier }) => {
                  const options = catalog.filter((m) => m.tier === tier);
                  const selected = catalog.find((m) => m.id === policy[field]);
                  return (
                    <div
                      key={field}
                      className="rounded-lg border border-slate-800 bg-slate-950/70 p-3.5"
                    >
                      <label className="mb-1.5 block text-xs font-medium text-slate-300">
                        {label}
                      </label>
                      <select
                        value={policy[field]}
                        onChange={(e) =>
                          setPolicy({ ...policy, [field]: e.target.value })
                        }
                        className="w-full rounded-md border border-slate-700 bg-slate-900 px-2.5 py-2 font-mono text-xs text-white focus:border-emerald-500 focus:outline-none"
                      >
                        {options.map((m) => (
                          <option key={m.id} value={m.id}>
                            {m.label} ({m.id})
                          </option>
                        ))}
                      </select>
                      {selected && (
                        <div className="mt-2 space-y-0.5 font-mono text-[11px] text-slate-400">
                          <div>Input: ${selected.promptPer1MUsd.toFixed(2)} / 1M tok</div>
                          <div>Output: ${selected.completionPer1MUsd.toFixed(2)} / 1M tok</div>
                          <div>Provider: {selected.provider.toUpperCase()}</div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </section>

            {error && (
              <div className="rounded-lg border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-200">
                {error}
              </div>
            )}

            {savedBanner && (
              <div className="flex items-center gap-2 rounded-lg border border-emerald-500/40 bg-emerald-500/10 p-3 text-xs text-emerald-200">
                <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                <span>Policy saved and active for incoming router requests.</span>
              </div>
            )}

            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 rounded-lg bg-emerald-500 px-5 py-2.5 text-sm font-semibold text-slate-950 transition hover:bg-emerald-400 disabled:opacity-50"
            >
              <Save className="h-4 w-4" />
              {saving ? "Saving Policy..." : "Save Autopilot Policy"}
            </button>
          </form>
        )}
      </main>
    </div>
  );
}
