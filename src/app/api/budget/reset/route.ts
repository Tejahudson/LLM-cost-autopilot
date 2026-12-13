import { NextRequest, NextResponse } from "next/server";
import { getCurrentPeriodKey } from "@/lib/pricing";
import { getStorageAdapter } from "@/lib/storage";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json().catch(() => ({}))) as {
      action?: "reset" | "simulate_soft_cap" | "simulate_hard_cap" | "reseed_demo";
    };

    const storage = getStorageAdapter();
    const policy = await storage.getPolicy();
    const periodKey = getCurrentPeriodKey();

    if (body.action === "reseed_demo" && storage.reseedDemo) {
      await storage.reseedDemo();
      const budget = await storage.getBudgetState(periodKey, policy.monthlyBudgetUsd);
      return NextResponse.json({ status: "reseeded", budget });
    }

    if (body.action === "simulate_soft_cap") {
      await storage.resetBudget(periodKey, policy.monthlyBudgetUsd);
      const targetUsed = Number(
        ((policy.monthlyBudgetUsd * (policy.softCapPct + 4)) / 100).toFixed(4)
      );
      const budget = await storage.incrementBudgetUsage(
        periodKey,
        policy.monthlyBudgetUsd,
        targetUsed
      );
      await storage.insertAlert({
        type: "soft_cap_warning",
        severity: "warning",
        message: `Simulated soft cap state: budget utilization set to ${((targetUsed / policy.monthlyBudgetUsd) * 100).toFixed(1)}%.`,
        metadata: { simulated: true, periodKey },
      });
      return NextResponse.json({ status: "simulated_soft_cap", budget });
    }

    if (body.action === "simulate_hard_cap") {
      await storage.resetBudget(periodKey, policy.monthlyBudgetUsd);
      const budget = await storage.incrementBudgetUsage(
        periodKey,
        policy.monthlyBudgetUsd,
        policy.monthlyBudgetUsd
      );
      await storage.insertAlert({
        type: "hard_cap_reached",
        severity: "critical",
        message: `Simulated 100% hard cap reached ($${policy.monthlyBudgetUsd.toFixed(2)}). Policy "${policy.hardCapBehavior}" active.`,
        metadata: { simulated: true, periodKey },
      });
      return NextResponse.json({ status: "simulated_hard_cap", budget });
    }

    const budget = await storage.resetBudget(periodKey, policy.monthlyBudgetUsd);
    return NextResponse.json({ status: "reset", budget });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Budget action failed";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
