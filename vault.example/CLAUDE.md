# Sample vault — structure notes

This is a minimal Obsidian-style vault used by BRAIN's automated tests and as a quick-start so the app boots with sample content on first clone.

## Layout

- `wiki/` — curated notes the app treats as first-class.
  - `_meta/` — notes about the vault itself.
  - `concepts/` — ideas, definitions, methods.
  - `entities/` — people, projects, products.
  - `sources/` — papers, books, articles you cite.
  - `areas/` — broad topics or domains.
- `raw/` — immutable source material. Treat as append-only.

Internal links use Obsidian's `[[Note Name]]` syntax. The app resolves them, renders previews, and feeds them to the graph view.

Replace this directory with your own vault when you're ready — see `docs/vault.md`.
