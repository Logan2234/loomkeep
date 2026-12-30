import { WORK_DOMAINS, type WorkDomain } from "@loomkeep/shared/catalog";
import { type MessageWorkKind } from "@loomkeep/shared/contracts";
import { CatalogSource, Domain, type MediaType } from "@loomkeep/shared/enums";
import { workPath } from "@loomkeep/shared/rules";
import { Injectable } from "@nestjs/common";
import { Prisma } from "@prisma/client";
import { BookItemService } from "../books/book-item.service";
import { sleep } from "../common/async.util";
import { ExpiringCache } from "../common/expiring-cache.util";
import { IgdbProvider } from "../games/providers/igdb.provider";
import { MediaProgressService } from "../media/media-progress.service";
import { TmdbProvider } from "../media/providers/tmdb.provider";
import { MusicItemService } from "../music/music-item.service";
import { podcastCoverUrl } from "../podcasts/podcast-cover.util";
import { PodcastItemService } from "../podcasts/podcast-item.service";
import { PrismaService } from "../prisma/prisma.service";
import { AgeGateService } from "../users/age-gate.service";
import { filterAdultContent } from "../users/age.util";
import { DomainGateService } from "../users/domain-gate.service";
import type {
  WorkSearchHitResponseDto,
  WorkSearchResultResponseDto,
} from "./dto/work-search-response.dto";
import {
  FOLD_FROM,
  FOLD_TO,
  foldForSearch,
  parseWorkQuery,
  rankWorks,
  type ParsedWorkQuery,
  type WorkCandidate,
} from "./work-search-ranking";

/**
 * Works returned per domain, at most: a domain whose titles match less well
 * still shows its best ones.
 */
const MAX_PER_DOMAIN = 10;
/** The instance's own works looked at per domain, at most. */
const LOCAL_PER_DOMAIN = 10;
/** The member's latest additions returned per domain, at most. */
const RECENT_PER_DOMAIN = 6;
/** A catalogue's results kept per source, at most. */
const CATALOG_PER_SOURCE = 8;
/**
 * How long a catalogue gets before the search answers without it. Its answer
 * still lands in the cache, for the next keystroke.
 */
const CATALOG_TIMEOUT_MS = 2_500;
/**
 * The same query asked again within this delay is answered from memory:
 * IGDB and MusicBrainz queue every call of the instance, so
 * repeated searches would hold everyone else up.
 */
const CATALOG_CACHE_TTL_MS = 10 * 60_000;
const CATALOG_CACHE_MAX = 500;

interface CatalogWork {
  source: string;
  sourceId: string;
  kind: MessageWorkKind;
  title: string;
  by: string | null;
  imageUrl: string | null;
  year: number | null;
  isAdult: boolean;
}

interface WorkRow {
  source: string;
  sourceId: string;
  kind: string;
  title: string;
  by: string | null;
  imageUrl: string | null;
  year: number | null;
  isAdult: boolean;
}

interface LocalRow extends WorkRow {
  trackers: number;
}

interface RecentRow extends WorkRow {
  addedAt: Date;
}

interface StatusRow {
  source: string;
  sourceId: string;
  kind: string;
  status: string;
}

const RELEASE_YEAR = Prisma.raw(`EXTRACT(YEAR FROM i."releaseDate")::int`);

/** Each domain's tables, for the instance's own works. */
const TABLES: Record<
  WorkDomain,
  {
    item: Prisma.Sql;
    externals: Prisma.Sql;
    entries: Prisma.Sql;
    itemKey: Prisma.Sql;
    image: Prisma.Sql;
    by: Prisma.Sql;
    year: Prisma.Sql;
    kind: Prisma.Sql;
    adult: Prisma.Sql;
  }
> = {
  [Domain.MEDIA]: {
    item: Prisma.raw(`"MediaItem"`),
    externals: Prisma.raw(`"MediaExternalId"`),
    entries: Prisma.raw(`"MediaEntry"`),
    itemKey: Prisma.raw(`"mediaItemId"`),
    image: Prisma.raw(`i."coverUrl"`),
    by: Prisma.raw(`NULL::text`),
    year: RELEASE_YEAR,
    kind: Prisma.raw(`i.type::text`),
    adult: Prisma.raw(`i."isAdult"`),
  },
  [Domain.GAMES]: {
    item: Prisma.raw(`"GameItem"`),
    externals: Prisma.raw(`"GameExternalId"`),
    entries: Prisma.raw(`"GameEntry"`),
    itemKey: Prisma.raw(`"gameItemId"`),
    image: Prisma.raw(`i."coverUrl"`),
    by: Prisma.raw(`NULL::text`),
    year: RELEASE_YEAR,
    kind: Prisma.raw(`'GAME'`),
    adult: Prisma.raw(`i."isAdult"`),
  },
  [Domain.BOOKS]: {
    item: Prisma.raw(`"BookItem"`),
    externals: Prisma.raw(`"BookExternalId"`),
    entries: Prisma.raw(`"BookEntry"`),
    itemKey: Prisma.raw(`"bookItemId"`),
    image: Prisma.raw(`i."coverUrl"`),
    by: Prisma.raw(`NULLIF(i.authors[1], '')`),
    year: RELEASE_YEAR,
    kind: Prisma.raw(`'BOOK'`),
    adult: Prisma.raw(`i."isAdult"`),
  },
  [Domain.MUSIC]: {
    item: Prisma.raw(`"MusicItem"`),
    externals: Prisma.raw(`"MusicExternalId"`),
    entries: Prisma.raw(`"MusicEntry"`),
    itemKey: Prisma.raw(`"musicItemId"`),
    image: Prisma.raw(`i."coverUrl"`),
    by: Prisma.raw(`NULLIF(array_to_string(i.artists, ', '), '')`),
    year: RELEASE_YEAR,
    kind: Prisma.raw(`'MUSIC'`),
    adult: Prisma.raw(`false`),
  },
  [Domain.PODCASTS]: {
    item: Prisma.raw(`"PodcastItem"`),
    externals: Prisma.raw(`"PodcastExternalId"`),
    entries: Prisma.raw(`"PodcastEntry"`),
    itemKey: Prisma.raw(`"podcastItemId"`),
    image: Prisma.raw(`i."coverUrl"`),
    by: Prisma.raw(`i.author`),
    // A show runs over years: none tells it apart.
    year: Prisma.raw(`NULL::int`),
    kind: Prisma.raw(`'PODCAST'`),
    adult: Prisma.raw(`false`),
  },
};

function workHref(domain: WorkDomain, kind: string, sourceId: string) {
  return domain === Domain.MEDIA
    ? workPath({ domain, type: kind as MediaType, sourceId })
    : workPath({ domain, sourceId });
}

/** What every query of the instance's own works reads, whatever its order. */
const workColumns = (t: (typeof TABLES)[WorkDomain]) => Prisma.sql`
  x.source::text AS source,
  x."externalId" AS "sourceId",
  ${t.kind} AS kind,
  i.title,
  ${t.by} AS by,
  ${t.image} AS "imageUrl",
  ${t.year} AS year,
  ${t.adult} AS "isAdult"`;

const toCandidate = (
  domain: WorkDomain,
  row: WorkRow,
  index: number,
  trackers: number,
): WorkCandidate => ({
  domain,
  index,
  trackers,
  source: row.source,
  sourceId: row.sourceId,
  hit: {
    kind: row.kind as MessageWorkKind,
    title: row.title,
    by: row.by,
    imageUrl:
      domain === "PODCASTS" ? podcastCoverUrl(row.imageUrl) : row.imageUrl,
    href: workHref(domain, row.kind, row.sourceId),
    year: row.year,
    isAdult: row.isAdult,
    status: null,
  },
});

const refKey = (ref: { source: string; sourceId: string; kind: string }) =>
  `${ref.kind}:${ref.source}:${ref.sourceId}`;

/**
 * One search over every enabled domain. The instance's own works — every
 * work any account tracks, cached — answer at once; catalogues are asked in
 * parallel, each given {@link CATALOG_TIMEOUT_MS}, and remembered for a while.
 */
@Injectable()
export class WorkSearchService {
  private readonly catalogCache = new ExpiringCache<CatalogWork[]>(
    CATALOG_CACHE_TTL_MS,
    CATALOG_CACHE_MAX,
  );

  constructor(
    private readonly prisma: PrismaService,
    private readonly domainGate: DomainGateService,
    private readonly ageGate: AgeGateService,
    private readonly tmdb: TmdbProvider,
    private readonly igdb: IgdbProvider,
    private readonly books: BookItemService,
    private readonly music: MusicItemService,
    private readonly podcasts: PodcastItemService,
    private readonly library: MediaProgressService,
  ) {}

  /** `catalogs: false`: the instance's own works only, for a first answer. */
  async search(
    userId: string,
    raw: string,
    options: { catalogs: boolean; lang?: string },
  ): Promise<WorkSearchResultResponseDto> {
    const query = parseWorkQuery(raw);
    const [enabled, allowAdult] = await Promise.all([
      this.domainGate.getEnabledDomains(userId),
      this.ageGate.allowsAdultContent(userId),
    ]);
    const domains = WORK_DOMAINS.filter(
      (domain) =>
        enabled.includes(domain) && (!query.isbn || domain === Domain.BOOKS),
    );

    const [local, catalogs] = await Promise.all([
      Promise.all(
        domains.map((domain) => this.local(domain, query, allowAdult)),
      ).then((lists) => lists.flat()),
      options.catalogs
        ? Promise.all(
            domains.map((domain) =>
              this.catalog(domain, query, options.lang).then((works) => ({
                domain,
                works,
              })),
            ),
          )
        : Promise.resolve([]),
    ]);

    const byHref = new Map<string, WorkCandidate>();
    for (const candidate of local) byHref.set(candidate.hit.href, candidate);

    for (const { domain, works } of catalogs) {
      for (const [index, work] of filterAdultContent(
        works ?? [],
        allowAdult,
      ).entries()) {
        const href = workHref(domain, work.kind, work.sourceId);
        const known = byHref.get(href);

        if (known) {
          known.index = Math.min(known.index, index);
          continue;
        }

        byHref.set(href, {
          domain,
          index,
          trackers: 0,
          source: work.source,
          sourceId: work.sourceId,
          hit: {
            kind: work.kind,
            title: work.title,
            by: work.by,
            imageUrl: work.imageUrl,
            href,
            year: work.year,
            isAdult: work.isAdult,
            status: null,
          },
        });
      }
    }

    const kept = new Map<WorkDomain, number>();
    const ranked = rankWorks([...byHref.values()], raw, query).filter(
      ({ domain }) => {
        const count = (kept.get(domain) ?? 0) + 1;
        kept.set(domain, count);
        return count <= MAX_PER_DOMAIN;
      },
    );
    await this.withStatuses(userId, ranked);

    return {
      items: ranked.map((candidate) => candidate.hit),
      unavailable: catalogs
        .filter(({ works }) => works === null)
        .map(({ domain }) => domain),
    };
  }

  /**
   * What the member last added to their library, latest first: up to
   * {@link RECENT_PER_DOMAIN} works of each enabled domain, so that one of them
   * can be shown alone.
   */
  async recent(userId: string): Promise<WorkSearchHitResponseDto[]> {
    const [enabled, allowAdult] = await Promise.all([
      this.domainGate.getEnabledDomains(userId),
      this.ageGate.allowsAdultContent(userId),
    ]);
    const rows = await Promise.all(
      WORK_DOMAINS.filter((domain) => enabled.includes(domain)).map(
        async (domain) => {
          const t = TABLES[domain];
          const works = await this.prisma.$queryRaw<RecentRow[]>`
            SELECT ${workColumns(t)}, e."createdAt" AS "addedAt"
            FROM ${t.entries} e
            JOIN ${t.item} i ON i.id = e.${t.itemKey}
            JOIN ${t.externals} x
              ON x.${t.itemKey} = i.id AND x.source::text = i."canonicalSource"::text
            WHERE e."userId" = ${userId} AND (${allowAdult} OR NOT ${t.adult})
            ORDER BY e."createdAt" DESC
            LIMIT ${RECENT_PER_DOMAIN}
          `;
          return works.map((row) => ({ domain, row }));
        },
      ),
    );

    const candidates = rows
      .flat()
      .sort((a, b) => b.row.addedAt.getTime() - a.row.addedAt.getTime())
      .map(({ domain, row }, index) => toCandidate(domain, row, index, 1));
    await this.withStatuses(userId, candidates);
    return candidates.map(({ hit }) => hit);
  }

  /** The instance's works of one domain whose title holds the query. */
  private async local(
    domain: WorkDomain,
    query: ParsedWorkQuery,
    allowAdult: boolean,
  ): Promise<WorkCandidate[]> {
    const t = TABLES[domain];
    const folded = foldForSearch(query.text);
    const pattern = `%${folded.replace(/[\\%_]/g, "\\$&")}%`;
    const title = Prisma.sql`lower(translate(i.title, ${FOLD_FROM}, ${FOLD_TO}))`;
    const matches =
      query.isbn !== null
        ? Prisma.sql`i.isbn = ${query.isbn}`
        : Prisma.sql`${title} LIKE ${pattern}`;

    const rows = await this.prisma.$queryRaw<LocalRow[]>`
      SELECT
        ${workColumns(t)},
        (SELECT count(*)::int FROM ${t.entries} e WHERE e.${t.itemKey} = i.id) AS trackers
      FROM ${t.item} i
      JOIN ${t.externals} x
        ON x.${t.itemKey} = i.id AND x.source::text = i."canonicalSource"::text
      WHERE ${matches} AND (${allowAdult} OR NOT ${t.adult})
      ORDER BY (${title} = ${folded}) DESC, trackers DESC
      LIMIT ${LOCAL_PER_DOMAIN}
    `;

    return rows.map((row, index) =>
      toCandidate(domain, row, index, row.trackers),
    );
  }

  /**
   * One domain's catalogue answer, or null when it failed or took longer
   * than {@link CATALOG_TIMEOUT_MS}.
   */
  private async catalog(
    domain: WorkDomain,
    query: ParsedWorkQuery,
    lang: string | undefined,
  ): Promise<CatalogWork[] | null> {
    const text = query.isbn ? `isbn:${query.isbn}` : query.text;
    const key = `${domain}|${lang ?? ""}|${foldForSearch(text)}`;

    return Promise.race([
      this.catalogCache.getOrLoad(key, () =>
        this.askCatalog(domain, text, lang),
      ),
      sleep(CATALOG_TIMEOUT_MS).then(() => null),
    ]).catch(() => null);
  }

  private async askCatalog(
    domain: WorkDomain,
    text: string,
    lang: string | undefined,
  ): Promise<CatalogWork[]> {
    const keep = <T>(items: T[]) => items.slice(0, CATALOG_PER_SOURCE);

    switch (domain) {
      case Domain.MEDIA: {
        const works = await this.tmdb.search(text, undefined, lang);
        return keep(works).map((media) => ({
          source: media.source,
          sourceId: media.sourceId,
          kind: media.type,
          title: media.title,
          by: null,
          imageUrl: media.coverUrl,
          year: media.year,
          isAdult: media.isAdult,
        }));
      }

      case Domain.GAMES:
        return keep(await this.igdb.search(text)).map((game) => ({
          source: game.source,
          sourceId: game.sourceId,
          kind: "GAME",
          title: game.title,
          by: null,
          imageUrl: game.coverUrl,
          year: game.year,
          isAdult: game.isAdult,
        }));

      case Domain.BOOKS:
        return keep(await this.books.search(text, lang)).map((book) => ({
          source: book.source,
          sourceId: book.sourceId,
          kind: "BOOK",
          title: book.title,
          by: book.authors[0] ?? null,
          imageUrl: book.coverUrl,
          year: book.year,
          isAdult: book.isAdult,
        }));

      case Domain.MUSIC:
        return keep(await this.music.search(text)).map((album) => ({
          source: album.source,
          sourceId: album.sourceId,
          kind: "MUSIC",
          title: album.title,
          by: album.artists.join(", ") || null,
          imageUrl: album.coverUrl,
          year: album.year,
          isAdult: false,
        }));

      case Domain.PODCASTS:
        return keep(await this.podcasts.search(text)).map((podcast) => ({
          source: podcast.source,
          sourceId: podcast.sourceId,
          kind: "PODCAST",
          title: podcast.title,
          by: podcast.author,
          imageUrl: podcast.coverUrl,
          year: null,
          isAdult: false,
        }));
    }
  }

  /**
   * Fills in the viewer's library status of the works they track. A series'
   * status is derived from its episodes, as the library shows it: the media
   * ones come from MediaProgressService, not the stored column.
   */
  private async withStatuses(
    userId: string,
    refs: WorkCandidate[],
  ): Promise<void> {
    const rows = await Promise.all([
      ...WORK_DOMAINS.filter((domain) => domain !== Domain.MEDIA).map(
        (domain) => {
          const ids = refs
            .filter((ref) => ref.domain === domain)
            .map((ref) => ref.sourceId);
          if (ids.length === 0) return [];
          const t = TABLES[domain];

          return this.prisma.$queryRaw<StatusRow[]>`
            SELECT
              x.source::text AS source,
              x."externalId" AS "sourceId",
              ${t.kind} AS kind,
              e.status::text AS status
            FROM ${t.entries} e
            JOIN ${t.item} i ON i.id = e.${t.itemKey}
            JOIN ${t.externals} x
              ON x.${t.itemKey} = i.id AND x.source::text = i."canonicalSource"::text
            WHERE e."userId" = ${userId} AND x."externalId" = ANY(${ids})
          `;
        },
      ),
      this.mediaStatuses(
        userId,
        refs.filter((ref) => ref.domain === Domain.MEDIA),
      ),
    ]);
    const statuses = new Map(rows.flat().map((row) => [refKey(row), row]));

    for (const ref of refs) {
      ref.hit.status =
        statuses.get(refKey({ ...ref, kind: ref.hit.kind }))?.status ?? null;
    }
  }

  private async mediaStatuses(
    userId: string,
    refs: WorkCandidate[],
  ): Promise<StatusRow[]> {
    const groups = new Map<string, WorkCandidate[]>();

    for (const ref of refs) {
      const key = `${ref.source}:${ref.hit.kind}`;
      groups.set(key, [...(groups.get(key) ?? []), ref]);
    }

    const lists = await Promise.all(
      [...groups.values()].map(async (group) => {
        const { source, hit } = group[0];
        const statuses = await this.library.statusesBySourceId(
          userId,
          source as CatalogSource,
          hit.kind as MediaType,
          group.map((ref) => ref.sourceId),
        );
        return [...statuses].map(([sourceId, status]) => ({
          source,
          sourceId,
          kind: hit.kind,
          status,
        }));
      }),
    );
    return lists.flat();
  }
}
