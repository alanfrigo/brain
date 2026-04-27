# BRAIN

> A self-hostable web app that renders an Obsidian vault as a navigable docs site and lets you talk to it through a Retrieval-Augmented chat grounded in your own notes.

`Next.js 15` · `FastAPI` · `LangChain` · `Voyage AI` · `Embedded ChromaDB` · `OpenRouter` · `GitHub OAuth`

![Dashboard](docs/screenshots/02-dashboard.png)

---

## What it is

BRAIN turns an Obsidian vault into a private, beautifully rendered website with a chat that answers questions over the entire vault and cites the source notes.

It is **single-user by design**. The whole surface is gated behind GitHub OAuth with a username allowlist; the FastAPI backend is never exposed to the public internet — it lives on an internal Docker network, fronted only by a reverse proxy that talks to the Next.js frontend.

## Feature tour

|   |   |
|---|---|
| Animated boot-sequence login | ![Login](docs/screenshots/01-login.png) |
| Vault rendering with backlinks | ![Note](docs/screenshots/03-note.png) |
| Wikilink hover previews | ![Wikilink preview](docs/screenshots/04-wikilink-preview.png) |
| Interactive force-directed graph | ![Graph](docs/screenshots/05-graph.png) |
| RAG chat with streaming citations | ![Chat](docs/screenshots/06-chat.png) |
| ⌘K command palette | ![Command palette](docs/screenshots/07-command-palette.png) |

## Get started

- **Run it locally** → [docs/SETUP.md](docs/SETUP.md)
- **Deploy it** → [docs/deployment/](docs/deployment/)
- **Bring your own vault** → [docs/vault.md](docs/vault.md)
- **Architecture & RAG internals** → [docs/architecture.md](docs/architecture.md)
- **Security model** → [docs/security.md](docs/security.md)

## Acknowledgements

Built on top of [Anthropic](https://www.anthropic.com/) (via [OpenRouter](https://openrouter.ai/)), [Voyage AI](https://www.voyageai.com/), [ChromaDB](https://www.trychroma.com/), [Next.js](https://nextjs.org/), [FastAPI](https://fastapi.tiangolo.com/), and [Caddy](https://caddyserver.com/).

## License

[MIT](LICENSE).
