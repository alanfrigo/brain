import { NextResponse, type NextRequest } from "next/server";
import { auth } from "@/lib/auth";
import { apiFetch } from "@/lib/api-client";

export async function GET(_req: NextRequest, ctx: { params: Promise<{ slug: string[] }> }) {
  const session = await auth();
  if (!session) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const { slug } = await ctx.params;
  // Slug segments come URL-decoded from Next; re-encode each segment so spaces
  // and other reserved chars survive the upstream call, but keep `/` between
  // them since FastAPI's {path:path} matcher needs the separators intact.
  const path = slug.map(encodeURIComponent).join("/");
  const res = await apiFetch(`/page/${path}`);
  const data = await res.json();
  return NextResponse.json(data, { status: res.status });
}
