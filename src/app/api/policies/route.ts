import { NextRequest, NextResponse } from "next/server";
import { MODEL_CATALOG } from "@/lib/pricing";
import { getStorageAdapter } from "@/lib/storage";
import type { RoutingPolicy } from "@/types/router";

export const dynamic = "force-dynamic";

export async function GET() {
  const storage = getStorageAdapter();
  const policy = await storage.getPolicy();
  return NextResponse.json({
    policy,
    catalog: Object.values(MODEL_CATALOG),
    storageMode: storage.mode,
  });
}

export async function PUT(request: NextRequest) {
  try {
    const body = (await request.json()) as Partial<RoutingPolicy>;

    if (
      body.monthlyBudgetUsd !== undefined &&
      (Number.isNaN(Number(body.monthlyBudgetUsd)) || Number(body.monthlyBudgetUsd) <= 0)
    ) {
      return NextResponse.json(
        { error: "monthlyBudgetUsd must be greater than 0" },
        { status: 400 }
      );
    }

    const mid = body.difficultyThresholdMid;
    const high = body.difficultyThresholdHigh;
    if (mid !== undefined && high !== undefined && mid >= high) {
      return NextResponse.json(
        { error: "difficultyThresholdMid must be lower than difficultyThresholdHigh" },
        { status: 400 }
      );
    }

    const storage = getStorageAdapter();
    const updated = await storage.updatePolicy(body);
    return NextResponse.json({ policy: updated, storageMode: storage.mode });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to update policy";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
