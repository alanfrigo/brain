import { NextResponse, type NextRequest } from "next/server";
import { auth } from "@/lib/auth";
import { apiFetch } from "@/lib/api-client";

export async function GET(req: NextRequest) {
  const session = await auth();
  if (!session) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const q = req.nextUrl.searchParams.toString();
  const res = await apiFetch(`/search?${q}`);
  const data = await res.json();
  return NextResponse.json(data, { status: res.status });
}
