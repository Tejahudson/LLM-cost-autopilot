import type { BudgetMode, DifficultyBand, ModelTier } from "@/types/router";

export function TierBadge({ tier }: { tier: ModelTier }) {
  const styles: Record<ModelTier, string> = {
    cheap: "bg-emerald-500/15 text-emerald-300 border-emerald-500/30",
    mid: "bg-sky-500/15 text-sky-300 border-sky-500/30",
    expert: "bg-violet-500/15 text-violet-300 border-violet-500/30",
  };
  const labels: Record<ModelTier, string> = {
    cheap: "CHEAP",
    mid: "MID-TIER",
    expert: "EXPERT",
  };

  return (
    <span
      className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-semibold tracking-wide ${styles[tier]}`}
    >
      {labels[tier]}
    </span>
  );
}

export function DifficultyBadge({ band }: { band: DifficultyBand }) {
  const styles: Record<DifficultyBand, string> = {
    easy: "bg-emerald-500/10 text-emerald-300 border-emerald-500/20",
    medium: "bg-amber-500/10 text-amber-300 border-amber-500/20",
    hard: "bg-rose-500/10 text-rose-300 border-rose-500/20",
  };

  return (
    <span
      className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-medium uppercase ${styles[band]}`}
    >
      {band}
    </span>
  );
}

export function BudgetModeBadge({ mode }: { mode: BudgetMode }) {
  const styles: Record<BudgetMode, string> = {
    normal: "bg-emerald-500/15 text-emerald-300 border-emerald-500/30",
    throttled: "bg-amber-500/15 text-amber-300 border-amber-500/30",
    capped: "bg-rose-500/15 text-rose-300 border-rose-500/30",
  };

  const labels: Record<BudgetMode, string> = {
    normal: "Normal",
    throttled: "Soft-Cap Throttled",
    capped: "Hard Cap Active",
  };

  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium ${styles[mode]}`}
    >
      {labels[mode]}
    </span>
  );
}
