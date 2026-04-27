#!/usr/bin/env bash
# Generates strong random secrets for the .env file. Print them; don't write.
set -euo pipefail

echo "NEXTAUTH_SECRET=$(openssl rand -base64 32)"
echo "INTERNAL_API_SECRET=$(openssl rand -base64 32)"
echo "ADMIN_REINDEX_TOKEN=$(openssl rand -base64 32)"
