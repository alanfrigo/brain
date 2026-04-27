import { signInternalJwt } from "./jwt";

const API_BASE_URL = process.env.API_BASE_URL || "http://api:8000";

// Server-only fetch helper. Signs an internal JWT and calls FastAPI.
// MUST only be called from server components or API routes (never client).
export async function apiFetch(path: string, init: RequestInit = {}): Promise<Response> {
  const token = await signInternalJwt({ sub: "web" });
  const headers = new Headers(init.headers);
  headers.set("Authorization", `Bearer ${token}`);
  return fetch(`${API_BASE_URL}${path}`, { ...init, headers, cache: "no-store" });
}
