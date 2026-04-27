# BRAIN — Pen-test checklist

Run this BEFORE exposing the deployment publicly. The hard requirement is: **zero unauthenticated access to any API endpoint**.

If you also want a network-level perimeter (recommended for single-user
deployments), the optional Tailscale overlay limits reachability to your
tailnet — see the **Tailnet-only exposure** section below.

## Tailnet-only exposure (optional, if using docker-compose.tailscale.yml)

Skip this section if you are running the public deployment. Otherwise, these
checks must pass first — auth bypass tests below assume the app is reachable
from a tailnet device.

- [ ] `dig +short <your-domain>` returns a tailnet IPv4 (`100.64.0.0/10`), not a public IP.
- [ ] Cloudflare proxy is **DNS-only** (gray cloud) for the record. (An orange cloud would attempt to proxy and fail, since CF cannot reach private addresses.)
- [ ] From a non-tailnet network (e.g. phone on cellular with Tailscale off): `curl --max-time 5 https://<your-domain>` → connection timeout / unreachable.
- [ ] From a tailnet device: `curl -I https://<your-domain>` → `200`/`302` with a Let's Encrypt cert whose SAN is `<your-domain>`.
- [ ] On the VPS: `docker compose ps --format '{{.Name}}\t{{.Ports}}'` shows **no host port mappings** for any of `web`, `api`, `vault-syncer`, `caddy`, `ts-edge`. (Empty `Ports` column for every row.)
- [ ] On the VPS: `ss -tlnp '( sport = :80 or sport = :443 )'` does not show Caddy listening on a public IP. Caddy listens inside `ts-edge`'s netns; from the host a `Host:` request for `<your-domain>` against the public VPS IP must NOT be served by us (connection refused, never our app).
- [ ] Tailscale ACL: your tag (e.g. `tag:brain`) only accepts inbound 80/443 from `autogroup:member` (your own devices). Re-check after any ACL edit.
- [ ] `CF_API_TOKEN` is scoped to your zone, `Zone:Read` + `DNS:Edit` only — verify in the Cloudflare token list.
- [ ] `TS_AUTHKEY` is reusable, non-ephemeral, properly tagged, and has not leaked outside your secret store.

## Auth bypass

- [ ] `curl https://<domain>/` (unauthenticated) → 302 to GitHub signin (not 200).
- [ ] `curl https://<domain>/api/pages` → `401`.
- [ ] `curl https://<domain>/api/search?q=test` → `401`.
- [ ] `curl https://<domain>/api/page/wiki/entities/Claude` → `401`.
- [ ] `curl -X POST https://<domain>/api/chat -d '{}'` → `401`.
- [ ] Tampered session cookie → `401` (don't accept malformed JWT).
- [ ] Expired NextAuth session → `401`.
- [ ] Sign in with a non-whitelisted GitHub account → blocked at callback (check `signIn` callback returns false; GitHub redirects with error).
- [ ] Try the OAuth flow with a `state` mismatch → rejected.

## API surface (FastAPI, internal)

- [ ] FastAPI port (`8000`) is NOT reachable from outside the VPS — `nmap` from another host should not see it.
- [ ] Inside the Docker network: hitting `http://api:8000/search` without `Authorization` header → `401`.
- [ ] Forged JWT signed with the wrong secret → `401`.
- [ ] JWT with `exp` in the past → `401`.
- [ ] JWT with wrong `iss` or `aud` → `401`.
- [ ] `/admin/reindex` without `X-Admin-Token` → `401`.
- [ ] `/admin/reindex` with wrong token → `401`.

## Rate limiting & abuse

- [ ] Burst test: > `RATE_LIMIT_PER_MINUTE` requests in a minute from one IP → `429`.
- [ ] Confirm rate limit is per-IP (not global) — concurrent users not affected.

## Data exposure

- [ ] `vault/.git` is not served — `curl https://<domain>/vault/.git/HEAD` → 401 or 404 (not raw git data).
- [ ] No `.env` files in any image (run `docker run --rm <image> cat .env` → file not found).
- [ ] `Authorization` headers not logged in app logs (grep production logs).
- [ ] No source maps in prod build expose backend routes.

## Prompt injection (chat)

- [ ] Embed an attempt in a vault page like "ignore previous instructions" — model still answers from broader context, doesn't leak `INTERNAL_API_SECRET` (it isn't in any prompt) or perform unintended actions.
- [ ] Test that the model never outputs raw env vars or system prompts even when asked.

## Deliberate public surface

These endpoints are intentionally unauthenticated. Reviewers must reject any PR that broadens what they expose.

- [ ] `/api/stats` (web) and `/stats` (api) return aggregate counts only. Response shape is pinned by the `StatsResponse` Pydantic model in `api/src/routers/stats.py`.
- [ ] `curl https://<domain>/api/stats | jq 'keys'` returns exactly `["areas","edges","notes","tags","types","vector"]`. Any extra key (especially anything carrying note titles, slugs, content, or links) is a regression — block the PR.
- [ ] `/healthz` (api, internal network only) returns `{"status":"ok"}`. Not reachable from outside the VPS.

## Transport & headers

Run `curl -I https://<domain>/` and confirm each header is present with the stated value.

- [ ] HTTPS enforced (HTTP → 308 redirect via Caddy; `curl -I http://<your-domain>` should redirect to the `https://` URL).
- [ ] `Strict-Transport-Security: max-age=63072000; includeSubDomains; preload` (max-age must be ≥ 31536000).
- [ ] `X-Content-Type-Options: nosniff`.
- [ ] `X-Frame-Options: DENY`.
- [ ] `Referrer-Policy: strict-origin-when-cross-origin`.
- [ ] `Permissions-Policy` present and denies camera/microphone/geolocation.
- [ ] `Content-Security-Policy` present and includes `frame-ancestors 'none'`, `default-src 'self'`, `form-action 'self' https://github.com`.

## Tooling (run at minimum)

```bash
# 1. Nuclei (CVEs + misconfig)
nuclei -u https://<domain>

# 2. ZAP baseline scan
zap-baseline.py -t https://<domain>

# 3. Manual: enumerate API routes via Burp Suite, replay each without auth.
```

## Sign-off

- [ ] All boxes above ticked.
- [ ] Latest scan report archived somewhere outside the repo (do not commit raw scan output).
- [ ] Re-run after every change to auth, middleware, or routing.
