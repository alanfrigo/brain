# Deployment

Three supported paths. Pick one.

| Path | When to use | Guide |
|---|---|---|
| **Docker Compose (public)** | A regular VPS with a public IP, ports 80/443 open, an A record pointing at it. The default. | [docker-compose.md](docker-compose.md) |
| **Tailscale + Caddy** | You want the app reachable only from your own devices. The deployment lives on a tailnet; public DNS resolves to a private tailnet IP. | [tailscale.md](tailscale.md) |
| **Managed PaaS (Easypanel, Coolify, Dokku, etc.)** | Adapt the Docker Compose path. The compose file is unmodified — point your PaaS at it, set env vars, do not let the host reverse proxy claim the domain (Caddy needs to). | [docker-compose.md](docker-compose.md) (the same one) |

All paths assume:
- You have configured `.env` per [configuration.md](../configuration.md).
- The vault is set up per [vault.md](../vault.md).
- You ran the [pen-test checklist](../pen-test-checklist.md) for your chosen path.

## Updating

Vault content updates flow automatically via `vault-syncer` (poll every `SYNC_INTERVAL_MIN` minutes; default 5).

To deploy code changes:

```bash
git pull
docker compose pull
docker compose up -d --build
```

For the Tailscale overlay, add `-f docker-compose.yml -f docker-compose.tailscale.yml` to those compose commands.

## Backups

Snapshot the `chroma_data` Docker volume periodically. Reindexing from scratch costs roughly $0.05 in Voyage credits and 2–3 minutes on a ~1000-chunk vault, so the embeddings are recoverable; the backup is for downtime, not data loss.

The vault itself lives in your git repo — that is its own backup.
