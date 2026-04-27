#!/usr/bin/env bash
# Local dev. Bind-mounts $VAULT_PATH into the api container, hot-reloads code.
set -euo pipefail

cd "$(dirname "$0")/.."

if [ -z "${VAULT_PATH:-}" ]; then
  echo "ERROR: VAULT_PATH must point to your local Obsidian vault."
  echo 'Examples:'
  echo '  export VAULT_PATH="$(pwd)/vault.example"           # bundled sample vault'
  echo '  export VAULT_PATH="/path/to/your/Obsidian/Vault"   # your own vault'
  exit 1
fi

if [ ! -f .env ]; then
  echo "ERROR: .env not found. Copy .env.example and fill in secrets."
  exit 1
fi

export VAULT_PATH
docker compose -f docker-compose.yml -f docker-compose.dev.yml up --build "$@"
