# Bringing your own vault

BRAIN reads a directory of Markdown files; it never writes to it. Two supported modes:

## A. Local directory (development)

Point `VAULT_PATH` on the host at any directory of Markdown notes. `docker-compose.dev.yml` bind-mounts it read-only into the api container at `/vault`.

```bash
export VAULT_PATH=/path/to/your/Obsidian/Vault
./scripts/dev.sh
./scripts/seed-embed.sh
```

If you don't have a vault yet, the bundled sample works:

```bash
export VAULT_PATH="$(pwd)/vault.example"
./scripts/dev.sh
./scripts/seed-embed.sh
```

## B. Git repo (production)

In production the `vault-syncer` sidecar clones your vault into the `vault_data` Docker volume on boot and `git pull`s every `SYNC_INTERVAL_MIN` minutes. On HEAD change it triggers `/admin/reindex`.

In `.env`:

```
VAULT_REPO=https://github.com/your-username/your-vault-repo.git
VAULT_BRANCH=main
SYNC_INTERVAL_MIN=5
# Required only if VAULT_REPO is private:
VAULT_GIT_TOKEN=ghp_xxx
```

Token guidance:
- Use a **fine-grained personal access token** (Settings → Developer settings → Personal access tokens → Fine-grained tokens).
- Repo access: **Only select repositories** → your vault.
- Permissions: **Contents: Read-only**.
- Set an expiry. Rotate periodically.

## Vault layout

BRAIN expects a top-level `wiki/` and `raw/` split, mirroring the bundled `vault.example/`:

```
your-vault/
  wiki/
    _meta/        # notes about the vault itself
    concepts/     # ideas, definitions, methods
    entities/     # people, projects, products
    sources/      # papers, articles, books
    areas/        # broad topics
  raw/            # immutable source material
```

The `wiki/` subdirectories are special-cased for typing in the graph view, but BRAIN accepts any Markdown under `VAULT_PATH`. Internal links use Obsidian's `[[Note Name]]` syntax. Frontmatter (YAML) is parsed and exposed as metadata.

## Inner-directory pattern

Some vault repos have a top-level wrapper directory (e.g. the repo root contains a single folder `MyVault/` which holds `wiki/` and `raw/`). In that case, point `VAULT_PATH` at the inner folder:

```
VAULT_PATH=/vault/MyVault
```

The `vault-syncer` clones into `/vault`; `VAULT_PATH=/vault/MyVault` tells the api the actual root.

## Starter vault

The bundled `vault.example/` contains 7 cross-linked sample notes covering retrieval, search, and a fictional study. It's meant to:

- Give the app boot-time content so you can verify the pipeline before plugging in real notes.
- Demonstrate the expected layout and frontmatter.
- Power the integration tests.

Replace it with your own content when you're ready. You can keep `_meta/` for vault-about-the-vault notes.

## Read-only enforcement

The api mounts the vault as `:ro`. The only writer is the `vault-syncer` container, which clones/pulls into `vault_data` on the prod path or which is bypassed entirely in dev (you bind-mount your live working directory). BRAIN itself has no UI for editing notes — Obsidian remains the authoring surface.
