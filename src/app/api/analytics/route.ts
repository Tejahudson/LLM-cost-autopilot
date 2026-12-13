import { NextResponse } from "next/server";
import { buildAnalyticsSummary } from "@/lib/analytics";
import { getStorageAdapter } from "@/lib/storage";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const storage = getStorageAdapter();
    const summary = await buildAnalyticsSummary(storage);
    return NextResponse.json(summary, {
      status: 200,
      headers: { "Cache-Control": "no-store" },
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to load analytics";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
