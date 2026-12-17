import { NextRequest, NextResponse } from "next/server";
import { getStorageAdapter } from "@/lib/storage";
import { routeQuery, RouterGatewayError } from "@/lib/router-engine";
import type { RouteQueryInput } from "@/types/router";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  try {
    const requiredKey = process.env.ROUTER_API_KEY;
    if (requiredKey) {
      const headerKey =
        request.headers.get("x-api-key") ??
        request.headers.get("authorization")?.replace(/^Bearer\s+/i, "");
      if (headerKey !== requiredKey) {
        return NextResponse.json(
          { error: "Unauthorized: invalid or missing API key", code: "UNAUTHORIZED" },
          { status: 401 }
        );
      }
    }

    const body = (await request.json()) as Partial<RouteQueryInput>;
    const storage = getStorageAdapter();
    const result = await routeQuery(
      {
        query: body.query ?? "",
        context: body.context,
        forceMode: body.forceMode,
        simulateMock: body.simulateMock,
        userId: body.userId ?? request.headers.get("x-forwarded-for") ?? "demo-user",
      },
      storage
    );

    return NextResponse.json(result, { status: 200 });
  } catch (err) {
    if (err instanceof RouterGatewayError) {
      return NextResponse.json(
        {
          error: err.message,
          code: err.code,
          ...(err.details ? { details: err.details } : {}),
        },
        { status: err.statusCode }
      );
    }
    const message = err instanceof Error ? err.message : "Unexpected router error";
    return NextResponse.json(
      { error: message, code: "INTERNAL_ERROR" },
      { status: 500 }
    );
  }
}
