#!/bin/sh
# shellcheck shell=busybox
# Loads the CC0 core of the latest MusicBrainz export into the `musicbrainz`
# database, next to `loomkeep` on the same server (ADR 0008). Run weekly by
# the host's cron, through the compose service of the same name:
#
#   docker compose --profile musicbrainz run --rm musicbrainz-import
#
# The archive is streamed, never stored: only the files and columns the
# catalog reads reach the disk, and each is deleted once loaded. While it runs
# the catalog is marked "importing" and the API falls back on the live API.
set -eu
set -o pipefail
export PGOPTIONS="-c client_min_messages=warning"

EXPORT_BASE="${MUSICBRAINZ_EXPORT_BASE:-https://data.metabrainz.org/pub/musicbrainz/data/fullexport}"
CATALOG_DB="${MUSICBRAINZ_DB:-musicbrainz}"
LOOMKEEP_DB="${POSTGRES_DB:-loomkeep}"
# The dump's columns follow this MusicBrainz schema: a newer one may move
# them, so the import stops rather than load them into the wrong place.
EXPECTED_SCHEMA_SEQUENCE=31
WORK=/work

STARTED_AT="$(date -u +%Y-%m-%dT%H:%M:%SZ)"
STEP="starting"

catalog() { psql -v ON_ERROR_STOP=1 -q -d "$CATALOG_DB" "$@"; }

# One JobRun row in loomkeep per run, read by Admin > Jobs.
record_run() {
  status="$1" summary="$2" error="$3"
  psql -v ON_ERROR_STOP=1 -q -d "$LOOMKEEP_DB" \
    -v started="$STARTED_AT" -v status="$status" \
    -v summary="$summary" -v error="$error" <<'SQL' || true
INSERT INTO "JobRun" (id, "jobKey", "startedAt", "finishedAt", status, summary, error)
VALUES (gen_random_uuid()::text, 'music.catalogImport', :'started'::timestamptz,
        now(), :'status'::"RunStatus", NULLIF(:'summary', ''), NULLIF(:'error', ''));
DELETE FROM "JobRun" WHERE "jobKey" = 'music.catalogImport' AND id NOT IN (
  SELECT id FROM "JobRun" WHERE "jobKey" = 'music.catalogImport'
  ORDER BY "startedAt" DESC LIMIT 50
);
SQL
}

# Optional dead-man's switch: Healthchecks.io alerts on a failed run, and on
# one that never happens.
ping_healthcheck() {
  [ -n "${HEALTHCHECKS_MUSICBRAINZ_IMPORT_URL:-}" ] || return 0
  curl -fsS -m 10 -o /dev/null "$HEALTHCHECKS_MUSICBRAINZ_IMPORT_URL$1" || true
}

on_exit() {
  code=$?
  rm -rf "$WORK"
  if [ "$code" -ne 0 ]; then
    catalog -c "UPDATE catalog_state SET status = 'failed', finished_at = now()" 2>/dev/null || true
    record_run FAILURE "" "Failed while $STEP (exit $code)"
    ping_healthcheck /fail
    echo "MusicBrainz import failed while $STEP." >&2
  fi
}
trap on_exit EXIT

# Everything runs from one function, which the shell reads whole before
# starting: a `git pull` that rewrites this file mid-import can't change the
# lines still to run.
main() {
apk add --no-cache --quiet curl tar bzip2

STEP="creating the catalog database"
exists="$(psql -tA -d postgres -c "SELECT 1 FROM pg_database WHERE datname = '$CATALOG_DB'")"
[ "$exists" = 1 ] || createdb "$CATALOG_DB"
catalog <<'SQL'
CREATE EXTENSION IF NOT EXISTS pg_trgm;
CREATE EXTENSION IF NOT EXISTS unaccent;
CREATE TABLE IF NOT EXISTS catalog_state (
  id int PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  status text NOT NULL,
  export text,
  started_at timestamptz,
  finished_at timestamptz,
  release_groups int
);
SQL

STEP="finding the latest export"
EXPORT="$(curl -fsSL "$EXPORT_BASE/LATEST")"
EXPECTED_SHA="$(curl -fsSL "$EXPORT_BASE/$EXPORT/SHA256SUMS" | awk '$2 == "*mbdump.tar.bz2" { print $1 }')"
[ -n "$EXPECTED_SHA" ]

catalog -v export="$EXPORT" <<'SQL'
INSERT INTO catalog_state (id, status, export, started_at)
VALUES (1, 'importing', :'export', now())
ON CONFLICT (id) DO UPDATE
SET status = 'importing', export = EXCLUDED.export,
    started_at = now(), finished_at = NULL;
SQL

STEP="downloading $EXPORT"
mkdir -p "$WORK"
cd "$WORK"
mkfifo archive.pipe
sha256sum <archive.pipe >archive.sha256 &
HASHER=$!
curl -fsSL "$EXPORT_BASE/$EXPORT/mbdump.tar.bz2" | tee archive.pipe |
  tar -xj SCHEMA_SEQUENCE \
    mbdump/release_group mbdump/release_group_primary_type \
    mbdump/release_group_secondary_type mbdump/release_group_secondary_type_join \
    mbdump/artist mbdump/artist_type mbdump/artist_credit mbdump/artist_credit_name \
    mbdump/link mbdump/link_type mbdump/l_release_group_url mbdump/l_artist_url \
    mbdump/url \
    mbdump/release mbdump/release_status mbdump/release_country \
    mbdump/release_unknown_country
wait "$HASHER"
[ "$(cut -d' ' -f1 archive.sha256)" = "$EXPECTED_SHA" ] || {
  echo "mbdump.tar.bz2 does not match its SHA256SUMS." >&2
  exit 1
}
[ "$(cat SCHEMA_SEQUENCE)" = "$EXPECTED_SCHEMA_SEQUENCE" ] || {
  echo "Schema $(cat SCHEMA_SEQUENCE), expected $EXPECTED_SCHEMA_SEQUENCE." >&2
  exit 1
}

STEP="emptying the catalog"
catalog <<'SQL'
DROP TABLE IF EXISTS release_group, release_group_primary_type,
  release_group_secondary_type, release_group_secondary_type_join, artist,
  artist_type, artist_credit, artist_credit_name, link, link_type,
  l_release_group_url, l_artist_url, url,
  release_group_raw, artist_raw, release, release_status, release_country,
  release_unknown_country;
CREATE UNLOGGED TABLE release_group_raw (
  id int, gid uuid, name text, artist_credit int, type int, comment text
);
CREATE TABLE release_group_primary_type (id int, name text);
CREATE TABLE release_group_secondary_type (id int, name text);
CREATE TABLE release_group_secondary_type_join (release_group int, secondary_type int);
CREATE UNLOGGED TABLE artist_raw (
  id int, gid uuid, name text, sort_name text,
  begin_date_year smallint, begin_date_month smallint, begin_date_day smallint,
  end_date_year smallint, end_date_month smallint, end_date_day smallint,
  type int, comment text
);
CREATE TABLE artist_type (id int, name text);
CREATE TABLE artist_credit (id int, name text);
CREATE TABLE artist_credit_name (
  artist_credit int, position smallint, artist int, name text, join_phrase text
);
CREATE TABLE link (id int, link_type int);
CREATE TABLE link_type (
  id int, gid uuid, entity_type0 text, entity_type1 text, name text
);
CREATE TABLE l_release_group_url (link int, entity0 int, entity1 int);
CREATE TABLE l_artist_url (link int, entity0 int, entity1 int);
CREATE TABLE url (id int, url text);
CREATE UNLOGGED TABLE release (id int, release_group int, status int);
CREATE UNLOGGED TABLE release_status (id int, name text);
CREATE UNLOGGED TABLE release_country (release int, year smallint, month smallint, day smallint);
CREATE UNLOGGED TABLE release_unknown_country (release int, year smallint, month smallint, day smallint);
SQL

# Copies the given tab-separated columns of a dump file into a table, then
# deletes the file. The dump is COPY's text format, where a tab inside a
# value is escaped: cutting on tabs is safe.
load() {
  table="$1" columns="$2" into="${3:-$1}"
  STEP="loading $table"
  cut -f"$columns" "mbdump/$table" | catalog -c "\\copy $into FROM STDIN"
  rm "mbdump/$table"
}

cut -f4 mbdump/l_release_group_url >url.ids

load release_group 1-6 release_group_raw
load release_group_primary_type 1,2
load release_group_secondary_type 1,2
load release_group_secondary_type_join 1,2
load artist 1-11,14 artist_raw
load artist_type 1,2
load artist_credit 1,2
load artist_credit_name 1-5
load link 1,2
load link_type 1,4,5,6,7
load l_release_group_url 2,3,4
load l_artist_url 2,3,4

STEP="keeping the artists' Wikidata links"
# An artist's page reads only its Wikidata item (photo and Wikipedia
# introduction): the rest of its links are dropped, and their URLs never loaded.
catalog <<'SQL'
DELETE FROM l_artist_url l
USING link k, link_type lt
WHERE k.id = l.link AND lt.id = k.link_type AND lt.name <> 'wikidata';
SQL
catalog -tA -c "SELECT entity1 FROM l_artist_url" >>url.ids

STEP="loading url"
# Of the ~5 GB of URLs, only those an album links to.
awk -F'\t' 'NR == FNR { keep[$1] = 1; next } keep[$1] { print $1 "\t" $3 }' \
  url.ids mbdump/url | catalog -c "\\copy url FROM STDIN"
rm mbdump/url url.ids

# Worked out here from the editions, dropped right after:
# - the first release date, only published in the non-commercial derived
#   dump: the album's earliest dated edition;
# - its number of editions, which ranks search results: a well-known album
#   has been reissued many times;
# - whether every edition is a bootleg, which an artist's discography leaves
#   out;
# - the accent-free, lower-case "title artist" text that search matches.
load release 1,5,6
load release_status 1,2
load release_country 1,3,4,5
load release_unknown_country 1-4
STEP="building the albums table"
catalog <<'SQL'
CREATE TABLE release_group AS
SELECT rg.id, rg.gid, rg.name, rg.artist_credit, rg.type, rg.comment,
       d.year AS first_release_year, d.month AS first_release_month,
       d.day AS first_release_day,
       coalesce(c.releases, 0) AS release_count,
       coalesce(c.bootleg, false) AS bootleg,
       lower(unaccent(rg.name || ' ' || ac.name)) AS search_text
FROM release_group_raw rg
JOIN artist_credit ac ON ac.id = rg.artist_credit
LEFT JOIN (
  SELECT r.release_group, count(*)::int AS releases,
         bool_and(s.name IS NOT DISTINCT FROM 'Bootleg') AS bootleg
  FROM release r LEFT JOIN release_status s ON s.id = r.status
  GROUP BY r.release_group
) c ON c.release_group = rg.id
LEFT JOIN (
  SELECT DISTINCT ON (r.release_group) r.release_group, e.year, e.month, e.day
  FROM release r
  JOIN (
    SELECT release, year, month, day FROM release_country
    UNION ALL
    SELECT release, year, month, day FROM release_unknown_country
  ) e ON e.release = r.id
  WHERE e.year IS NOT NULL
  ORDER BY r.release_group, e.year, e.month NULLS LAST, e.day NULLS LAST
) d ON d.release_group = rg.id;
DROP TABLE release_group_raw, release, release_status, release_country,
  release_unknown_country;
SQL

STEP="building the artists table"
# The artist search matches the accent-free, lower-case name, and ranks
# namesakes by how many release groups credit them.
catalog <<'SQL'
CREATE TABLE artist AS
SELECT a.*, lower(unaccent(a.name)) AS search_name,
       coalesce(c.release_groups, 0) AS release_group_count
FROM artist_raw a
LEFT JOIN (
  SELECT acn.artist, count(DISTINCT rg.id)::int AS release_groups
  FROM artist_credit_name acn
  JOIN release_group rg ON rg.artist_credit = acn.artist_credit
  GROUP BY acn.artist
) c ON c.artist = a.id;
DROP TABLE artist_raw;
SQL

STEP="indexing"
catalog <<'SQL'
SET maintenance_work_mem = '256MB';
ALTER TABLE release_group ADD PRIMARY KEY (id);
CREATE UNIQUE INDEX release_group_gid ON release_group (gid);
CREATE INDEX release_group_artist_credit ON release_group (artist_credit);
CREATE INDEX release_group_search ON release_group USING gin (search_text gin_trgm_ops);
ALTER TABLE release_group_primary_type ADD PRIMARY KEY (id);
ALTER TABLE release_group_secondary_type ADD PRIMARY KEY (id);
ALTER TABLE release_group_secondary_type_join ADD PRIMARY KEY (release_group, secondary_type);
ALTER TABLE artist ADD PRIMARY KEY (id);
CREATE UNIQUE INDEX artist_gid ON artist (gid);
CREATE INDEX artist_search ON artist USING gin (search_name gin_trgm_ops);
ALTER TABLE artist_type ADD PRIMARY KEY (id);
CREATE INDEX l_artist_url_entity0 ON l_artist_url (entity0);
ALTER TABLE artist_credit ADD PRIMARY KEY (id);
ALTER TABLE artist_credit_name ADD PRIMARY KEY (artist_credit, position);
CREATE INDEX artist_credit_name_artist ON artist_credit_name (artist);
ALTER TABLE link ADD PRIMARY KEY (id);
ALTER TABLE link_type ADD PRIMARY KEY (id);
CREATE INDEX l_release_group_url_entity0 ON l_release_group_url (entity0);
ALTER TABLE url ADD PRIMARY KEY (id);
ANALYZE;
SQL

STEP="finishing"
COUNT="$(catalog -tA -c "SELECT count(*) FROM release_group")"
catalog -c "UPDATE catalog_state SET status = 'ready', finished_at = now(), release_groups = $COUNT"
record_run SUCCESS "$COUNT albums ($EXPORT)" ""
ping_healthcheck ""
echo "MusicBrainz import done: $COUNT albums from $EXPORT."
}

main
