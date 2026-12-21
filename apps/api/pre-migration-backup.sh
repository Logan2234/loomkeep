#!/bin/sh
# Runs before `prisma migrate deploy` at every start: when migrations are
# pending, dumps the database first, the way BackupService does (pg_dump
# piped through age to BACKUP_DIR, never in the clear). A migration that
# drops a column can't be undone by going back to the previous image; this
# dump can. Named like the nightly dumps, it shows up in Admin > Backups.
#
# PRE_MIGRATION_BACKUP=false turns it off. A dump that fails stops the start
# before any migration runs.
set -eu
# The image's sh is busybox ash, which has it: a pg_dump that fails mid-pipe
# must fail the dump, not just age.
# shellcheck disable=SC3040
set -o pipefail

case "${PRE_MIGRATION_BACKUP:-true}" in
  false | FALSE | 0 | no) exit 0 ;;
esac

# Up to date: exit 0. An unreachable database is left to `migrate deploy`,
# whose error says more.
if status=$(node_modules/.bin/prisma migrate status 2>&1); then
  exit 0
fi
case "$status" in
  *"not yet been applied"*) ;;
  *) exit 0 ;;
esac

if [ -z "${BACKUP_ENCRYPTION_PUBLIC_KEY:-}" ]; then
  echo "Pending migrations, but BACKUP_ENCRYPTION_PUBLIC_KEY is not set: no dump taken." >&2
  exit 0
fi

fail() {
  if [ -n "${file:-}" ]; then rm -f "$file.partial"; fi
  echo "The pre-migration dump failed: no migration was applied. Fix the cause, or start with PRE_MIGRATION_BACKUP=false to migrate without a dump." >&2
  exit 1
}

dir="${BACKUP_DIR:-/data/backups}"
mkdir -p "$dir" || fail
suffix=$(od -An -N4 -tx1 /dev/urandom | tr -d ' \n')
file="$dir/loomkeep-$(date -u +%Y-%m-%d-%H-%M-%S)-$suffix.sql.age"

# libpq reads the URL itself, minus Prisma's `?schema=` it doesn't know.
if ! pg_dump --dbname="${DATABASE_URL%%\?*}" --no-owner --no-privileges --clean --if-exists |
  age --armor --recipient "$BACKUP_ENCRYPTION_PUBLIC_KEY" >"$file.partial"; then
  fail
fi
mv "$file.partial" "$file"
echo "Pending migrations: database dumped to $file"
