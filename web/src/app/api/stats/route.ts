import { NextResponse } from "next/server";
import { apiFetch } from "@/lib/api-client";

// Deliberately public proxy. Response shape is pinned by the api-side
// StatsResponse pydantic model (api/src/routers/stats.py); never extend
// this with note titles, slugs, or content. The pre-auth /signin screen
// reads it to decorate the boot animation.
export async function GET() {
  try {
    const res = await apiFetch("/stats");
    if (!res.ok) {
      return NextResponse.json({ error: "upstream_failed" }, { status: 502 });
    }
    return NextResponse.json(await res.json(), { status: 200 });
  } catch {
    return NextResponse.json({ error: "upstream_unreachable" }, { status: 502 });
  }
}
