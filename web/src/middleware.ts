import NextAuth from "next-auth";
import { NextResponse } from "next/server";
import { authConfig } from "@/lib/auth.config";

// Mount a separate, edge-safe NextAuth instance directly from the config so
// the middleware bundle does not pull in the full Node-side auth pipeline
// (jose JWE / compression streams). The richer instance lives in src/lib/auth.ts.
const { auth } = NextAuth(authConfig);

// Global auth gate. Runs on every request that matches `config.matcher`.
// Behavior:
//  - /api/auth/*  → bypass (NextAuth's own routes)
//  - any other /api/*  → 401 JSON if no session
//  - any UI route  → 302 to signin if no session
export default auth((req) => {
  const { pathname } = req.nextUrl;

  if (pathname.startsWith("/api/auth")) return NextResponse.next();
  if (pathname === "/signin") return NextResponse.next();
  if (pathname === "/api/stats") return NextResponse.next();

  if (!req.auth) {
    if (pathname.startsWith("/api/")) {
      return NextResponse.json({ error: "unauthorized" }, { status: 401 });
    }
    const signinUrl = new URL("/signin", req.nextUrl.origin);
    signinUrl.searchParams.set("callbackUrl", req.nextUrl.pathname);
    return NextResponse.redirect(signinUrl);
  }

  return NextResponse.next();
});

export const config = {
  // Match everything except Next internals + static assets.
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
