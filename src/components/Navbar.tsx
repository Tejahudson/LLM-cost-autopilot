"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Activity, Cpu, SlidersHorizontal, Zap } from "lucide-react";

const NAV_ITEMS = [
  { href: "/", label: "Router Playground", icon: Zap },
  { href: "/dashboard", label: "Cost vs. Quality Dashboard", icon: Activity },
  { href: "/policies", label: "Budgets & Policies", icon: SlidersHorizontal },
];

export function Navbar({
  storageMode,
  liveProviders,
}: {
  storageMode?: "supabase" | "local_demo";
  liveProviders?: boolean;
}) {
  const pathname = usePathname();

  return (
    <header className="sticky top-0 z-30 border-b border-slate-800/80 bg-slate-950/90 backdrop-blur">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-4 py-3 sm:px-6">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-gradient-to-br from-emerald-500 to-cyan-500 text-slate-950 shadow-lg shadow-emerald-500/20">
            <Cpu className="h-5 w-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-base font-semibold tracking-tight text-white">
                LLM Cost Autopilot
              </span>
              <span className="hidden rounded border border-slate-700 bg-slate-900 px-1.5 py-0.5 text-[10px] font-medium text-slate-300 sm:inline-block">
                Model Router v1
              </span>
            </div>
            <p className="text-xs text-slate-400">
              Difficulty-aware routing, cascade fallback &amp; hard budget caps
            </p>
          </div>
        </div>

        <nav className="flex items-center gap-1 rounded-lg border border-slate-800 bg-slate-900/70 p-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = pathname === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition ${
                  active
                    ? "bg-slate-800 text-white shadow-sm"
                    : "text-slate-400 hover:text-slate-200"
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="hidden items-center gap-2 lg:flex">
          <span
            className={`rounded-full border px-2.5 py-1 text-[11px] font-medium ${
              storageMode === "supabase"
                ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-300"
                : "border-amber-500/30 bg-amber-500/10 text-amber-300"
            }`}
          >
            {storageMode === "supabase" ? "Supabase Postgres" : "Local Demo Store"}
          </span>
          <span
            className={`rounded-full border px-2.5 py-1 text-[11px] font-medium ${
              liveProviders
                ? "border-cyan-500/30 bg-cyan-500/10 text-cyan-300"
                : "border-slate-700 bg-slate-900 text-slate-300"
            }`}
          >
            {liveProviders ? "Live API Keys" : "Simulated LLMs"}
          </span>
        </div>
      </div>
    </header>
  );
}
