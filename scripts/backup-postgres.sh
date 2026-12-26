#!/usr/bin/env bash
set -Eeuo pipefail
umask 077

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"
BACKUP_DIR="${BACKUP_DIR:-$ROOT/backups}"
mkdir -p "$BACKUP_DIR"
STAMP="$(date -u +%Y%m%dT%H%M%SZ)"
TARGET="$BACKUP_DIR/ajsosa-postgres-$STAMP.dump"
TEMP="$TARGET.partial"

cleanup() { rm -f "$TEMP"; }
trap cleanup EXIT

docker compose exec -T postgres sh -ec 'pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" -Fc' > "$TEMP"
test -s "$TEMP"
mv "$TEMP" "$TARGET"
trap - EXIT
printf 'Database backup created: %s\n' "$TARGET"
printf 'Copy this file to encrypted off-site storage and record its checksum.\n'
