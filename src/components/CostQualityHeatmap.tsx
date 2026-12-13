"use client";

import type { DifficultyBand, HeatmapCell, ModelTier } from "@/types/router";

const BANDS: DifficultyBand[] = ["easy", "medium", "hard"];
const TIERS: ModelTier[] = ["cheap", "mid", "expert"];

const BAND_LABELS: Record<DifficultyBand, string> = {
  easy: "Easy Queries (0.00–0.44)",
  medium: "Medium Queries (0.45–0.77)",
  hard: "Hard Queries (0.78–1.00)",
};

const TIER_LABELS: Record<ModelTier, string> = {
  cheap: "Cheap Tier",
  mid: "Mid Tier",
  expert: "Expert Tier",
};

function cellColorClass(qualityPct: number, count: number): string {
  if (count === 0) {
    return "border-slate-800/80 bg-slate-900/40 text-slate-500";
  }
  if (qualityPct >= 90) {
    return "border-emerald-500/40 bg-emerald-500/15 text-emerald-200";
  }
  if (qualityPct >= 75) {
    return "border-amber-500/40 bg-amber-500/15 text-amber-200";
  }
  return "border-rose-500/40 bg-rose-500/15 text-rose-200";
}

export function CostQualityHeatmap({ cells }: { cells: HeatmapCell[] }) {
  const lookup = new Map<string, HeatmapCell>();
  for (const c of cells) {
    lookup.set(`${c.difficultyBand}:${c.modelTier}`, c);
  }

  return (
    <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-5">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold text-white">
            Cost vs. Quality Heatmap
          </h3>
          <p className="text-xs text-slate-400">
            Estimated quality retention &amp; average USD cost across query difficulty and routed tier
          </p>
        </div>
        <div className="flex items-center gap-3 text-[11px] text-slate-400">
          <span className="flex items-center gap-1">
            <span className="h-2.5 w-2.5 rounded-sm bg-emerald-500/50" /> ≥90% Quality
          </span>
          <span className="flex items-center gap-1">
            <span className="h-2.5 w-2.5 rounded-sm bg-amber-500/50" /> 75–89%
          </span>
          <span className="flex items-center gap-1">
            <span className="h-2.5 w-2.5 rounded-sm bg-rose-500/50" /> &lt;75%
          </span>
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full border-separate border-spacing-2 text-left">
          <thead>
            <tr>
              <th className="w-48 text-xs font-medium text-slate-400">
                Difficulty \ Model Tier
              </th>
              {TIERS.map((tier) => (
                <th
                  key={tier}
                  className="text-center text-xs font-semibold uppercase tracking-wider text-slate-300"
                >
                  {TIER_LABELS[tier]}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {BANDS.map((band) => (
              <tr key={band}>
                <td className="pr-2 text-xs font-medium text-slate-300">
                  {BAND_LABELS[band]}
                </td>
                {TIERS.map((tier) => {
                  const cell = lookup.get(`${band}:${tier}`) ?? {
                    difficultyBand: band,
                    modelTier: tier,
                    count: 0,
                    avgCostUsd: 0,
                    avgQualityPct: 0,
                  };
                  return (
                    <td key={tier}>
                      <div
                        className={`rounded-lg border p-3 text-center transition hover:scale-[1.01] ${cellColorClass(
                          cell.avgQualityPct,
                          cell.count
                        )}`}
                      >
                        {cell.count > 0 ? (
                          <>
                            <div className="text-base font-bold">
                              {cell.avgQualityPct.toFixed(0)}%
                            </div>
                            <div className="mt-0.5 font-mono text-[11px] opacity-90">
                              ${cell.avgCostUsd.toFixed(5)} avg
                            </div>
                            <div className="mt-1 text-[10px] opacity-75">
                              {cell.count} {cell.count === 1 ? "query" : "queries"}
                            </div>
                          </>
                        ) : (
                          <div className="py-2 text-xs text-slate-600">—</div>
                        )}
                      </div>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
