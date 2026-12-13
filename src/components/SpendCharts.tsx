"use client";

import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { AnalyticsSummary } from "@/types/router";

const TIER_COLORS: Record<string, string> = {
  cheap: "#10b981",
  mid: "#38bdf8",
  expert: "#a78bfa",
};

export function SpendCharts({ data }: { data: AnalyticsSummary }) {
  return (
    <div className="grid gap-5 lg:grid-cols-2">
      <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-5">
        <div className="mb-4">
          <h3 className="text-sm font-semibold text-white">
            Cumulative Spend: Autopilot vs. All-Expert Baseline
          </h3>
          <p className="text-xs text-slate-400">
            Compares actual routed cost against sending every query to{" "}
            <span className="font-mono text-slate-300">
              {data.policy.expertModel}
            </span>
          </p>
        </div>

        <div className="h-64 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={data.spendSeries}>
              <defs>
                <linearGradient id="baselineGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#a78bfa" stopOpacity={0.35} />
                  <stop offset="95%" stopColor="#a78bfa" stopOpacity={0.02} />
                </linearGradient>
                <linearGradient id="actualGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#10b981" stopOpacity={0.45} />
                  <stop offset="95%" stopColor="#10b981" stopOpacity={0.02} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
              <XAxis dataKey="label" stroke="#64748b" fontSize={11} />
              <YAxis
                stroke="#64748b"
                fontSize={11}
                tickFormatter={(v) => `$${Number(v).toFixed(3)}`}
              />
              <Tooltip
                contentStyle={{
                  backgroundColor: "#0f172a",
                  border: "1px solid #334155",
                  borderRadius: "8px",
                  fontSize: "12px",
                }}
                formatter={(val: number, name: string) => [
                  `$${Number(val).toFixed(6)}`,
                  name === "cumulativeBaselineUsd"
                    ? "All-Expert Baseline"
                    : "Autopilot Actual",
                ]}
              />
              <Area
                type="monotone"
                dataKey="cumulativeBaselineUsd"
                stroke="#a78bfa"
                strokeWidth={2}
                fillOpacity={1}
                fill="url(#baselineGrad)"
              />
              <Area
                type="monotone"
                dataKey="cumulativeActualUsd"
                stroke="#10b981"
                strokeWidth={2}
                fillOpacity={1}
                fill="url(#actualGrad)"
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </div>

      <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-5">
        <div className="mb-4">
          <h3 className="text-sm font-semibold text-white">
            Routing Distribution by Model Tier
          </h3>
          <p className="text-xs text-slate-400">
            Target policy: route easy/routine traffic to cheap tier, reserve expert tier for complex reasoning
          </p>
        </div>

        <div className="h-64 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={data.tierDistribution}>
              <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
              <XAxis
                dataKey="tier"
                stroke="#64748b"
                fontSize={12}
                tickFormatter={(t) => String(t).toUpperCase()}
              />
              <YAxis stroke="#64748b" fontSize={11} allowDecimals={false} />
              <Tooltip
                contentStyle={{
                  backgroundColor: "#0f172a",
                  border: "1px solid #334155",
                  borderRadius: "8px",
                  fontSize: "12px",
                }}
                formatter={(val: number, _name, item) => [
                  `${val} requests (${item.payload.pct}%) • $${item.payload.costUsd.toFixed(5)}`,
                  "Volume",
                ]}
              />
              <Bar dataKey="count" radius={[6, 6, 0, 0]}>
                {data.tierDistribution.map((entry) => (
                  <Cell
                    key={entry.tier}
                    fill={TIER_COLORS[entry.tier] ?? "#38bdf8"}
                  />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>
    </div>
  );
}
