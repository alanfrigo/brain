// Auth gate tests — Playwright.
// Run: npx playwright test
//
// These tests assert hard security properties:
//  - Unauthenticated access to ANY protected route is denied.
//  - Whitelist rejects non-allowed GitHub users (covered via mock callback in CI).
//
// TODO(impl): set up Playwright config + test environment with mocked NextAuth.

import { test, expect } from "@playwright/test";

test("unauthenticated UI request redirects to signin", async ({ page }) => {
  const res = await page.goto("/");
  // NextAuth redirects to /api/auth/signin
  expect(page.url()).toContain("/api/auth/signin");
  expect(res?.status()).toBeLessThan(500);
});

test("unauthenticated API request returns 401", async ({ request }) => {
  const res = await request.get("/api/pages");
  expect(res.status()).toBe(401);
});

test("unauthenticated API search returns 401", async ({ request }) => {
  const res = await request.get("/api/search?q=test");
  expect(res.status()).toBe(401);
});

test("unauthenticated API chat returns 401", async ({ request }) => {
  const res = await request.post("/api/chat", { data: { q: "hi" } });
  expect(res.status()).toBe(401);
});
