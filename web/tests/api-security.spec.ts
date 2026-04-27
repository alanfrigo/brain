// API surface security tests — Playwright.
// Asserts that EVERY route under /api (except /api/auth/*) requires a session.
//
// TODO(impl): introspect Next.js manifest at runtime to enumerate routes
// instead of hardcoding. For now we list known endpoints explicitly.

import { test, expect } from "@playwright/test";

const PROTECTED_ROUTES: { method: "GET" | "POST"; path: string }[] = [
  { method: "GET", path: "/api/pages" },
  { method: "GET", path: "/api/search?q=test" },
  { method: "GET", path: "/api/page/wiki/entities/Claude" },
  { method: "POST", path: "/api/chat" },
];

for (const route of PROTECTED_ROUTES) {
  test(`unauthenticated ${route.method} ${route.path} returns 401`, async ({ request }) => {
    const res = route.method === "GET" ? await request.get(route.path) : await request.post(route.path, { data: {} });
    expect(res.status()).toBe(401);
  });
}
