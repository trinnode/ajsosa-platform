#!/usr/bin/env bash
set -Eeuo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"

if [[ -z "${BACKUP_FILE:-}" || ! -f "$BACKUP_FILE" ]]; then
  echo "Set BACKUP_FILE to an existing custom-format PostgreSQL dump." >&2
  exit 2
fi
if [[ "${CONFIRM_RESTORE:-}" != "YES" ]]; then
  echo "Restore is destructive. Set CONFIRM_RESTORE=YES after confirming the target database." >&2
  exit 2
fi

echo "Stopping the web service before restore..."
docker compose stop web

echo "Restoring $BACKUP_FILE into the configured PostgreSQL database..."
docker compose exec -T postgres sh -ec 'pg_restore --exit-on-error --clean --if-exists --no-owner -U "$POSTGRES_USER" -d "$POSTGRES_DB"' < "$BACKUP_FILE"

echo "Applying any forward database migrations..."
docker compose run --rm migrate

echo "Starting the web service..."
docker compose up -d web
echo "Restore completed. Verify /api/health and run the post-restore checks in docs/OPERATIONS.md."
