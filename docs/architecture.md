# Architecture

## Topology

```
                     ┌──────────────────────────────────┐
                     │  your-domain.example  (HTTPS)    │
                     └───────────────┬──────────────────┘
                                     │
                                     ▼
   ┌─────────────────────────────────────────────────────────┐
   │ Docker host                                             │
   │                                                         │
   │   ┌─────────┐                                           │
   │   │  Caddy  │  TLS terminator + reverse proxy           │
   │   └────┬────┘                                           │
   │        │                                                │
   │        ▼                                                │
   │   ┌─────────────────────────────┐                       │
   │   │ web — Next.js 15            │                       │
   │   │ NextAuth · ⌘K · graph · UI  │                       │
   │   └────────────┬────────────────┘                       │
   │                │ internal HS256 JWT                     │
   │                ▼                                        │
   │   ┌─────────────────────────────┐                       │
   │   │ api — FastAPI               │                       │
   │   │  ├─ Voyage embeddings       │                       │
   │   │  ├─ Embedded ChromaDB       │                       │
   │   │  ├─ In-memory BM25 + RRF    │                       │
   │   │  └─ OpenRouter LLM streaming│                       │
   │   └────┬───────────────┬────────┘                       │
   │        ▼               ▼                                │
   │   chroma_data    vault_data (ro)                        │
   │                        ▲                                │
   │                        │ git pull                       │
   │   ┌─────────────────────────────┐                       │
   │   │ vault-syncer                │                       │
   │   │ git fetch → POST /reindex   │                       │
   │   └─────────────────────────────┘                       │
   └─────────────────────────────────────────────────────────┘
```

A request flow, end-to-end: the browser hits `your-domain.example`. Caddy terminates TLS and forwards to `web`. Next.js handles auth via NextAuth, signs a short-lived HS256 JWT, and proxies API calls into the internal Docker network where FastAPI lives. The api hits embedded ChromaDB plus the in-memory BM25 index for retrieval and streams LLM tokens back via SSE through OpenRouter.

The optional Tailscale overlay (`docker-compose.tailscale.yml`) inserts a `ts-edge` sidecar between Caddy and the public network: Caddy joins the sidecar's netns and only listens on the tailnet IP. See [deployment/tailscale.md](deployment/tailscale.md).

## How RAG works

**Indexing.** Markdown documents are chunked by heading (so `heading_path` becomes part of every chunk's metadata). Blocks longer than 2000 chars are sub-split with a 200-char overlap. Each chunk inherits the parent doc's `title`, `type`, `area`, and `tags` so the retriever can filter and the renderer can show provenance.

**Embedding.** Voyage `voyage-3` (1024 dims, multilingual). Embeddings are batched 16-at-a-time with a 90 s back-off on `429`s, then upserted into the embedded ChromaDB collection `vault_chunks` (cosine similarity). The Chroma client is a `PersistentClient` writing to `/data/chroma`, mounted as the `chroma_data` Docker volume.

**Retrieval.** Hybrid Reciprocal Rank Fusion. For each query the API runs:
- top-`2k` cosine search on Chroma (collapsing chunks back to slugs, keeping the best chunk per slug),
- top-`2k` BM25 over the in-memory vault index,
- merges them with RRF (`alpha = 0.7` on the vector list) and returns the top-`k` slugs.

If the Chroma client cannot be opened, the path silently falls back to BM25-only — the chat keeps working with degraded quality.

**Routing.** A fast regex classifier handles greetings and meta-questions and short-circuits to a direct answer; everything else hits a small fast LLM (`router_model`, default Haiku) that decides `needs_vault` vs `direct`. Real answers stream from `LLM_MODEL` (default Sonnet) over SSE, with a separate citation event so the UI can render the source chips while text is still streaming.

**Reindex.** `vault-syncer` runs `git fetch` + `git reset --hard origin/<branch>` every `SYNC_INTERVAL_MIN`. On HEAD change it posts to `/admin/reindex` with the `X-Admin-Token` header. The reindex pipeline reloads the vault, rechunks, re-embeds, upserts, and prunes chunks for slugs that no longer exist.

Code paths: `api/src/rag/store.py` · `api/src/rag/retriever.py` · `api/src/rag/embedder.py` · `api/src/rag/router.py` · `api/src/vault/service.py`.

## Repository layout

```
.
├── web/                     Next.js app — UI, auth, API gateway
│   └── src/
│       ├── app/             App Router pages + API routes
│       ├── components/      shell, markdown renderer, login
│       ├── lib/             auth config, internal JWT, api client
│       └── middleware.ts
├── api/                     FastAPI backend
│   └── src/
│       ├── routers/         search, chat, pages, admin, stats
│       ├── rag/             store, retriever, embedder, router
│       ├── vault/           vault loader + in-memory BM25
│       ├── security/        JWT + admin-token verification
│       └── settings.py      pydantic-settings config
├── vault.example/           bundled sample vault (replace with your own)
├── ops/
│   ├── caddy/               public + tailscale Caddyfiles
│   └── vault-syncer/        cron git pull + reindex trigger
├── scripts/                 dev / seed-embed / new-secret
├── docs/
│   ├── SETUP.md
│   ├── configuration.md
│   ├── vault.md
│   ├── security.md
│   ├── architecture.md
│   ├── pen-test-checklist.md
│   └── deployment/
├── docker-compose.yml             default: public Caddy
├── docker-compose.tailscale.yml   optional overlay
├── docker-compose.dev.yml         dev override
└── .env.example
```

## Tech decisions

| Layer | Choice | Why |
|---|---|---|
| Frontend | Next.js 15 App Router, React 19, Tailwind 3.4 | Server components by default, edge-safe middleware. |
| Auth | NextAuth.js v5, GitHub provider, single-user allowlist | Single user — keep auth boring and verifiable. |
| Backend | FastAPI 0.115+, Python 3.12, uv | Type-safe DI, fast iteration. |
| RAG | LangChain primitives, embedded ChromaDB | No external vector DB to operate. |
| Embeddings | Voyage `voyage-3` | Strong multilingual retrieval at 1024 dims. |
| LLM | OpenRouter (default `anthropic/claude-sonnet-4`) | Single API key for many providers; configurable via `LLM_MODEL`. |
| Edge | Caddy | Automatic Let's Encrypt; HTTP-01 by default, DNS-01 supported. |
