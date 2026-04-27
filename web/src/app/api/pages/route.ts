import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { apiFetch } from "@/lib/api-client";

export async function GET() {
  const session = await auth();
  if (!session) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const res = await apiFetch("/pages");
  const data = await res.json();
  return NextResponse.json(data, { status: res.status });
}
