#!/usr/bin/env bash
# Initial embedding pass. Calls /admin/reindex on the running api.
set -euo pipefail

cd "$(dirname "$0")/.."

# Load .env
set -a
# shellcheck disable=SC1091
source .env
set +a

API_URL="${API_URL:-http://localhost:8000}"

echo "Seeding embeddings via $API_URL/admin/reindex ..."
curl -fsS -X POST "$API_URL/admin/reindex" \
  -H "X-Admin-Token: $ADMIN_REINDEX_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{}'
echo
echo "Done. Check api logs for progress."
