# BRAIN — Project notes for Claude

This file gives future Claude sessions (and the user) the context needed to work on this codebase efficiently.

## What this project is

A self-hostable web app that renders an Obsidian vault as documentation, with an AI chat (RAG) over the whole content. Single-user, GitHub-OAuth-gated, deployed via Docker Compose. See `docs/architecture.md` for design, `docs/deployment/` for deployment options.

## Vault source of truth

- The app reads a directory of Markdown files; it never writes to it.
- In dev, the host directory at `$VAULT_PATH` is bind-mounted into the `api` container at `/vault`. A `vault.example/` is included in the repo so the app boots with sample content on first clone.
- In production, the `vault-syncer` sidecar clones a user-supplied git repo into the `vault_data` volume and `git pull`s on a configurable interval, then triggers `/admin/reindex`.
- The vault may have its own `CLAUDE.md` describing structure (typically `raw/` for immutable sources and `wiki/{entities,concepts,sources,areas,_meta}` for curated notes). **Never write to the vault from this app — read-only.**

See `docs/vault.md` for the full bring-your-own-vault flow.

## Tech decisions (locked in)

| | |
|---|---|
| Frontend | Next.js 15 (App Router, TypeScript), Tailwind |
| Backend | FastAPI (Python 3.12), uv for deps |
| RAG framework | LangChain (Python) |
| Embedding | Voyage AI `voyage-3` (1024 dims) |
| Vector store | Embedded ChromaDB (persistent client, mounted Docker volume) |
| LLM | configurable via `LLM_MODEL` env, routed through OpenRouter |
| Auth | NextAuth.js with GitHub OAuth provider |
| Inter-service | Internal HS256 JWT (`INTERNAL_API_SECRET`), short TTL (5 min) |
| Hosting | Docker Compose; deployment options in `docs/deployment/` |

## Hard security requirements

1. **Zero unauthenticated endpoints**, ever. NextAuth gates the UI and Next API routes via `web/src/middleware.ts`. FastAPI applies `verify_jwt` as an app-level dependency so no route can accidentally skip it.
2. **GitHub username whitelist** — `signIn` callback rejects anyone but `ALLOWED_GITHUB_USER`.
3. **FastAPI is never exposed publicly** — only the `web` service is published by the reverse proxy. `api` lives on an internal Docker network. The vector store is embedded inside the `api` process (no external service to expose).
4. **Admin endpoint** (`/admin/reindex`) uses a separate token (`ADMIN_REINDEX_TOKEN`), not user JWTs. Only the syncer calls it.
5. **Pen-test checklist** in `docs/pen-test-checklist.md` must pass before deploy.

When working on auth or the API surface, treat any deviation from the above as a bug, not a refactor opportunity.

## How to run locally

```bash
cp .env.example .env                  # fill secrets
export VAULT_PATH="$(pwd)/vault.example"   # or your own Obsidian vault path
./scripts/dev.sh                      # docker compose dev
./scripts/seed-embed.sh               # initial embedding
open http://localhost:3000
```

See `docs/SETUP.md` for the full walkthrough.

## Conventions

- Python: `ruff` for lint/format, type hints everywhere, `pydantic-settings` for config.
- TypeScript: strict mode, no `any`, server components by default, `'use client'` only when needed.
- Tests live next to their target (`web/tests/`, `api/tests/`). Auth/security tests are non-negotiable.
- Markdown files in this repo (READMEs, this file, `docs/`) are docs — write naturally.

## Things that look weird but are intentional

- **Single `.env` at the repo root is the only env file.** Both `web` and `api` containers receive their values from it via docker-compose interpolation. Do not create `web/.env.local`, `api/.env`, or any per-service env file — they are duplicates that drift out of sync. `.dockerignore` in each service prevents accidental copies from leaking into images.
- `INTERNAL_API_SECRET` is one value used by both `web` and `api` (shared HMAC key for the internal JWT).
- The vector store is an embedded ChromaDB `PersistentClient` writing to `CHROMA_PATH` (default `/data/chroma`, mounted as the `chroma_data` Docker volume). Collection name `vault_chunks`. The collection auto-creates on first use; a graceful-degrade path falls back to BM25-only retrieval if the client cannot be opened. See `api/src/rag/store.py`.
- Hybrid retrieval is implemented client-side in `api/src/rag/retriever.py` via Reciprocal Rank Fusion of Chroma vector results and the in-memory BM25 index in `vault.service`.
- The default `docker-compose.yml` is the public deployment; `docker-compose.tailscale.yml` is an opt-in overlay that puts Caddy behind a Tailscale sidecar (`ts-edge`) for tailnet-only access. See `docs/deployment/tailscale.md`.
