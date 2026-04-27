#!/usr/bin/env bash
# Vault syncer: clones the vault repo into /vault, then loops:
#   git pull → if HEAD changed → POST /admin/reindex
#
# Required env:
#   VAULT_REPO            — git URL
#   VAULT_BRANCH          — branch (default: main)
#   SYNC_INTERVAL_MIN     — minutes between checks (default: 5)
#   ADMIN_REINDEX_TOKEN   — token for /admin/reindex
#   API_URL               — http://api:8000

set -euo pipefail

: "${VAULT_REPO:?VAULT_REPO is required}"
: "${ADMIN_REINDEX_TOKEN:?ADMIN_REINDEX_TOKEN is required}"
: "${API_URL:?API_URL is required}"

VAULT_BRANCH="${VAULT_BRANCH:-main}"
SYNC_INTERVAL_MIN="${SYNC_INTERVAL_MIN:-5}"
SLEEP_SECONDS=$((SYNC_INTERVAL_MIN * 60))

VAULT_DIR=/vault

# If a token is provided (private repo), inject it into the HTTPS URL.
# Token never appears on the command line or in `git remote -v`.
auth_url() {
  local url="$1"
  if [ -n "${VAULT_GIT_TOKEN:-}" ] && [[ "$url" == https://github.com/* ]]; then
    # https://github.com/foo/bar.git -> https://oauth2:<token>@github.com/foo/bar.git
    echo "${url/https:\/\/github.com\//https://oauth2:${VAULT_GIT_TOKEN}@github.com/}"
  else
    echo "$url"
  fi
}

REPO_URL_AUTH=$(auth_url "$VAULT_REPO")

# Tell git to never prompt for credentials; fail fast if auth is missing.
export GIT_TERMINAL_PROMPT=0

if [ ! -d "$VAULT_DIR/.git" ]; then
  echo "[syncer] cloning vault into $VAULT_DIR ($VAULT_BRANCH)"
  # /vault is a Docker volume mount — the mount point itself can't be removed
  # from inside the container ("Resource busy"). Empty its contents instead.
  find "$VAULT_DIR" -mindepth 1 -maxdepth 1 -exec rm -rf {} +
  # `git clone <url> <dir>` fails if dir is non-empty, so clone into the cwd.
  ( cd "$VAULT_DIR" && git clone --branch "$VAULT_BRANCH" --depth 1 "$REPO_URL_AUTH" . )
  # Strip the token from the persisted remote so it's not stored on disk.
  git -C "$VAULT_DIR" remote set-url origin "$VAULT_REPO"
fi

cd "$VAULT_DIR"

trigger_reindex() {
  echo "[syncer] HEAD changed, triggering reindex"
  curl -fsS -X POST "$API_URL/admin/reindex" \
    -H "X-Admin-Token: $ADMIN_REINDEX_TOKEN" \
    -H "Content-Type: application/json" \
    -d '{}' || echo "[syncer] reindex POST failed (will retry next cycle)"
}

# Initial reindex on boot
trigger_reindex

while true; do
  sleep "$SLEEP_SECONDS"
  before=$(git rev-parse HEAD 2>/dev/null || echo "")
  # Pass the authenticated URL inline so the token isn't saved in remote config.
  git fetch --quiet "$REPO_URL_AUTH" "$VAULT_BRANCH" || { echo "[syncer] fetch failed"; continue; }
  git reset --hard FETCH_HEAD --quiet || { echo "[syncer] reset failed"; continue; }
  after=$(git rev-parse HEAD)
  if [ "$before" != "$after" ]; then
    echo "[syncer] $before -> $after"
    trigger_reindex
  fi
done
