import { MusicSource } from "@loomkeep/shared/enums";
import { Injectable, Logger, OnModuleDestroy } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { Pool } from "pg";
import type { MusicSummaryResponseDto } from "../dto/music-summary-response.dto";
import type {
  ArtistReleaseGroup,
  MusicArtistCredit,
  MusicArtistMatch,
  MusicUrlRelation,
  ProviderMusicArtist,
  ProviderMusicCore,
} from "./music-provider.types";
import {
  coverUrlFor,
  datePrecision,
  externalLinksFrom,
  parseYear,
  recordsFirst,
  toIsoDate,
  wikidataIdFrom,
} from "./musicbrainz.provider";

// A finished import is checked for once a minute, so a search never waits
// on it; an import that starts is noticed within that minute.
const READY_CHECK_TTL_MS = 60_000;
// The live API answers when the local catalog is slow, as when it is absent.
const QUERY_TIMEOUT_MS = 3_000;
const SEARCH_LIMIT = 20;
// An artist page's discography, best known first: Mozart or a prolific DJ
// credit thousands of release groups, most of them obscure reissues.
const MAX_ARTIST_RELEASE_GROUPS = 500;
const ARTIST_MATCH_LIMIT = 10;
// Per artist: a whole library's artists are read at once.
const MAX_STUDIO_ALBUMS = 200;
const MBID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

interface AlbumRow {
  gid: string;
  name: string;
  artists: string[] | null;
  type: string | null;
  first_release_year: number | null;
  first_release_month: number | null;
  first_release_day: number | null;
}

const ALBUM_COLUMNS = `
  rg.gid, rg.name, t.name AS type,
  rg.first_release_year, rg.first_release_month, rg.first_release_day,
  (SELECT array_agg(a.name ORDER BY acn.position)
   FROM artist_credit_name acn JOIN artist a ON a.id = acn.artist
   WHERE acn.artist_credit = rg.artist_credit) AS artists`;

/**
 * The local copy of MusicBrainz's CC0 core, in the `musicbrainz` database the
 * weekly import fills (ADR 0008). Read first; the caller falls back on the
 * live API while it is absent, being reloaded, or doesn't know an album.
 */
@Injectable()
export class LocalMusicBrainzCatalog implements OnModuleDestroy {
  private readonly logger = new Logger(LocalMusicBrainzCatalog.name);
  private readonly pool: Pool;
  private ready: { value: boolean; checkedAt: number } | null = null;

  constructor(config: ConfigService) {
    this.pool = new Pool({
      connectionString: catalogUrl(config),
      max: 4,
      connectionTimeoutMillis: QUERY_TIMEOUT_MS,
      query_timeout: QUERY_TIMEOUT_MS,
    });
    // An idle connection the server dropped must not take the API down.
    this.pool.on("error", (err) =>
      this.logger.warn(`Local MusicBrainz connection lost: ${err.message}`),
    );
  }

  async onModuleDestroy(): Promise<void> {
    await this.pool.end();
  }

  /** Whether a finished import is there to read. */
  async isReady(): Promise<boolean> {
    if (this.ready && Date.now() - this.ready.checkedAt < READY_CHECK_TTL_MS) {
      return this.ready.value;
    }

    let value = false;

    try {
      const { rows } = await this.pool.query<{ status: string }>(
        "SELECT status FROM catalog_state",
      );
      value = rows[0]?.status === "ready";
    } catch {
      // No `musicbrainz` database: the instance simply doesn't have one.
    }

    if (value !== this.ready?.value) {
      this.logger.log(
        value
          ? "Local MusicBrainz catalog ready"
          : "No local MusicBrainz catalog: using the live API",
      );
    }

    this.ready = { value, checkedAt: Date.now() };
    return value;
  }

  /**
   * Albums whose "title artist" holds the query's words, accents and case
   * aside. Equally close matches go by their number of editions: the
   * well-known album first.
   */
  async search(query: string): Promise<MusicSummaryResponseDto[]> {
    const { rows } = await this.pool.query<AlbumRow>(
      `SELECT ${ALBUM_COLUMNS}
       FROM release_group rg
       LEFT JOIN release_group_primary_type t ON t.id = rg.type
       WHERE lower(unaccent($1)) <% rg.search_text
       ORDER BY word_similarity(lower(unaccent($1)), rg.search_text) DESC,
                rg.release_count DESC
       LIMIT ${SEARCH_LIMIT}`,
      [query],
    );
    return recordsFirst(rows.map(toSummary));
  }

  /** The album without its editions, or null when the catalog doesn't know it. */
  async getCore(sourceId: string): Promise<ProviderMusicCore | null> {
    if (!MBID.test(sourceId)) return null;

    const { rows } = await this.pool.query<
      AlbumRow & {
        id: number;
        comment: string;
        credits: MusicArtistCredit[] | null;
      }
    >(
      `SELECT ${ALBUM_COLUMNS}, rg.id, rg.comment,
         (SELECT json_agg(json_build_object(
                   'id', a.gid, 'name', a.name, 'sortName', a.sort_name)
                 ORDER BY acn.position)
          FROM artist_credit_name acn JOIN artist a ON a.id = acn.artist
          WHERE acn.artist_credit = rg.artist_credit) AS credits
       FROM release_group rg
       LEFT JOIN release_group_primary_type t ON t.id = rg.type
       WHERE rg.gid = $1`,
      [sourceId],
    );
    const album = rows[0];
    if (!album) return null;

    const { rows: urlRelations } = await this.pool.query<MusicUrlRelation>(
      `SELECT lt.name AS type, u.url
       FROM l_release_group_url l
       JOIN link k ON k.id = l.link
       JOIN link_type lt ON lt.id = k.link_type
       JOIN url u ON u.id = l.entity1
       WHERE l.entity0 = $1`,
      [album.id],
    );
    const date = dateOf(album);

    return {
      summary: toSummary(album),
      genres: null,
      albumType: album.type,
      releaseDate: toIsoDate(date),
      releaseDatePrecision: datePrecision(date),
      primaryArtistId: album.credits?.[0]?.id ?? null,
      artistCredits: album.credits ?? [],
      wikidataId: wikidataIdFrom(urlRelations),
      externalIds: [{ source: MusicSource.MUSICBRAINZ, externalId: album.gid }],
      disambiguation: album.comment || null,
      externalLinks: externalLinksFrom(urlRelations),
      urlRelations,
    };
  }

  /**
   * The title and primary type (Album, EP, Single…) of each album the catalog
   * knows, by MusicBrainz id: an import sorts a whole listening history at once.
   */
  async albumTypes(
    sourceIds: string[],
  ): Promise<Map<string, { title: string; type: string | null }>> {
    const ids = sourceIds.filter((id) => MBID.test(id));
    if (ids.length === 0) return new Map();

    const { rows } = await this.pool.query<{
      gid: string;
      name: string;
      type: string | null;
    }>(
      `SELECT rg.gid, rg.name, t.name AS type
       FROM release_group rg
       LEFT JOIN release_group_primary_type t ON t.id = rg.type
       WHERE rg.gid = ANY($1::uuid[])`,
      [ids],
    );
    return new Map(
      rows.map((row) => [row.gid, { title: row.name, type: row.type }]),
    );
  }

  /**
   * An artist and the release groups they're credited on, or null when the
   * catalog doesn't know them.
   */
  async getArtist(artistId: string): Promise<ProviderMusicArtist | null> {
    if (!MBID.test(artistId)) return null;

    const { rows } = await this.pool.query<ArtistRow>(
      `SELECT a.id, a.gid, a.name, t.name AS type,
         a.begin_date_year, a.begin_date_month, a.begin_date_day,
         a.end_date_year, a.end_date_month, a.end_date_day,
         (SELECT u.url FROM l_artist_url l JOIN url u ON u.id = l.entity1
          WHERE l.entity0 = a.id LIMIT 1) AS wikidata
       FROM artist a
       LEFT JOIN artist_type t ON t.id = a.type
       WHERE a.gid = $1`,
      [artistId],
    );
    const artist = rows[0];
    if (!artist) return null;

    const { rows: groups } = await this.pool.query<
      AlbumRow & { release_count: number; secondary_types: string[] | null }
    >(
      `SELECT ${ALBUM_COLUMNS}, rg.release_count,
         (SELECT array_agg(st.name)
          FROM release_group_secondary_type_join j
          JOIN release_group_secondary_type st ON st.id = j.secondary_type
          WHERE j.release_group = rg.id) AS secondary_types
       FROM release_group rg
       LEFT JOIN release_group_primary_type t ON t.id = rg.type
       WHERE rg.artist_credit IN
         (SELECT artist_credit FROM artist_credit_name WHERE artist = $1)
         AND NOT rg.bootleg
       ORDER BY rg.release_count DESC
       LIMIT ${MAX_ARTIST_RELEASE_GROUPS}`,
      [artist.id],
    );

    return {
      id: artist.gid,
      name: artist.name,
      type: artist.type,
      begin: datePart(
        artist.begin_date_year,
        artist.begin_date_month,
        artist.begin_date_day,
      ),
      end: datePart(
        artist.end_date_year,
        artist.end_date_month,
        artist.end_date_day,
      ),
      wikidataId: artist.wikidata
        ? wikidataIdFrom([{ type: "wikidata", url: artist.wikidata }])
        : null,
      releaseGroups: groups.map((group): ArtistReleaseGroup => ({
        summary: toSummary(group),
        secondaryTypes: group.secondary_types ?? [],
        firstReleaseDate: dateOf(group) ?? null,
        releaseCount: group.release_count,
      })),
    };
  }

  /**
   * Each artist's studio albums (no live, compilation, soundtrack or remix
   * album, no bootleg), oldest first: one query for a whole library.
   */
  async studioAlbumsOf(
    artistIds: string[],
  ): Promise<Map<string, MusicSummaryResponseDto[]>> {
    const ids = artistIds.filter((id) => MBID.test(id));
    const byArtist = new Map<string, MusicSummaryResponseDto[]>();
    if (ids.length === 0) return byArtist;

    const { rows } = await this.pool.query<AlbumRow & { artist: string }>(
      // Ranked on ids alone, the columns (and their credit subquery) read
      // only for the albums kept. DISTINCT, not `IN (SELECT …)`: an artist
      // named twice in a credit is one album, and the semi-join made Postgres
      // sort the whole artist_credit_name table (seconds, not milliseconds).
      `SELECT albums.artist, ${ALBUM_COLUMNS}
       FROM (
         SELECT artist, release_group,
           row_number() OVER (PARTITION BY artist
             ORDER BY year NULLS LAST, month NULLS LAST, day NULLS LAST) AS rank
         FROM (
           SELECT DISTINCT a.gid AS artist, rg.id AS release_group,
             rg.first_release_year AS year, rg.first_release_month AS month,
             rg.first_release_day AS day
           FROM artist a
           JOIN artist_credit_name credit ON credit.artist = a.id
           JOIN release_group rg ON rg.artist_credit = credit.artist_credit
           JOIN release_group_primary_type t ON t.id = rg.type
           WHERE a.gid = ANY($1::uuid[]) AND t.name = 'Album' AND NOT rg.bootleg
             AND NOT EXISTS (SELECT 1 FROM release_group_secondary_type_join j
                             WHERE j.release_group = rg.id)
         ) credited
       ) albums
       JOIN release_group rg ON rg.id = albums.release_group
       JOIN release_group_primary_type t ON t.id = rg.type
       WHERE albums.rank <= ${MAX_STUDIO_ALBUMS}
       ORDER BY albums.rank`,
      [ids],
    );

    const seen = new Set<string>();

    for (const row of rows) {
      const key = `${row.artist}:${row.gid}`;
      if (seen.has(key)) continue;
      seen.add(key);
      const albums = byArtist.get(row.artist) ?? [];
      albums.push(toSummary(row));
      byArtist.set(row.artist, albums);
    }

    return byArtist;
  }

  /** Artists whose name holds the query's words, the most released first. */
  async searchArtists(query: string): Promise<MusicArtistMatch[]> {
    const { rows } = await this.pool.query<{
      gid: string;
      name: string;
      release_group_count: number;
      top: string | null;
    }>(
      `SELECT a.gid, a.name, a.release_group_count,
         (SELECT rg.name FROM release_group rg
          WHERE rg.artist_credit IN
            (SELECT artist_credit FROM artist_credit_name WHERE artist = a.id)
          ORDER BY rg.release_count DESC LIMIT 1) AS top
       FROM artist a
       WHERE lower(unaccent($1)) <% a.search_name
       ORDER BY word_similarity(lower(unaccent($1)), a.search_name) DESC,
                a.release_group_count DESC
       LIMIT ${ARTIST_MATCH_LIMIT}`,
      [query],
    );
    return rows.map((row) => ({
      id: row.gid,
      name: row.name,
      releaseGroupCount: row.release_group_count,
      score: null,
      topReleaseGroup: row.top,
    }));
  }
}

interface ArtistRow {
  id: number;
  gid: string;
  name: string;
  type: string | null;
  begin_date_year: number | null;
  begin_date_month: number | null;
  begin_date_day: number | null;
  end_date_year: number | null;
  end_date_month: number | null;
  end_date_day: number | null;
  wikidata: string | null;
}

/**
 * `MUSICBRAINZ_DATABASE_URL`, else `DATABASE_URL` pointed at the
 * `musicbrainz` database: the one the compose import fills, on the same
 * server.
 */
function catalogUrl(config: ConfigService): string | undefined {
  const explicit = config.get<string>("MUSICBRAINZ_DATABASE_URL");
  if (explicit) return explicit;

  const main = config.get<string>("DATABASE_URL");
  if (!main) return undefined;
  const url = new URL(main);
  url.pathname = "/musicbrainz";
  url.searchParams.delete("schema");
  return url.toString();
}

function dateOf(album: AlbumRow): string | undefined {
  return (
    datePart(
      album.first_release_year,
      album.first_release_month,
      album.first_release_day,
    ) ?? undefined
  );
}

/** "YYYY", "YYYY-MM" or "YYYY-MM-DD", the way the MusicBrainz API dates. */
function datePart(
  year: number | null,
  month: number | null,
  day: number | null,
): string | null {
  if (!year) return null;
  const pad = (n: number) => String(n).padStart(2, "0");
  if (!month) return String(year).padStart(4, "0");
  return `${String(year).padStart(4, "0")}-${pad(month)}${day ? `-${pad(day)}` : ""}`;
}

function toSummary(album: AlbumRow): MusicSummaryResponseDto {
  return {
    source: MusicSource.MUSICBRAINZ,
    sourceId: album.gid,
    title: album.name,
    artists: album.artists ?? [],
    year: parseYear(dateOf(album)),
    coverUrl: coverUrlFor(album.gid),
    albumType: album.type,
  };
}
