import { ErrorCode, type WorkDomain } from "@loomkeep/shared/catalog";
import { type AdminCacheSort } from "@loomkeep/shared/contracts";
import { type MediaType, type WorkTargetType } from "@loomkeep/shared/enums";
import { workPath } from "@loomkeep/shared/rules";
import { HttpStatus, Injectable, Logger } from "@nestjs/common";
import type { Prisma } from "@prisma/client";
import { BookItemService } from "../books/book-item.service";
import { AppException } from "../common/app.exception";
import {
  CATALOG_SYNC_TTL_MS,
  isCatalogFresh,
} from "../common/catalog-sync.util";
import { canonicalExternalId } from "../common/external-id.util";
import { GameItemService } from "../games/game-item.service";
import { MediaItemService } from "../media/media-item.service";
import { MusicItemService } from "../music/music-item.service";
import { PodcastItemService } from "../podcasts/podcast-item.service";
import { PrismaService } from "../prisma/prisma.service";
import type { AdminCacheDeleteOrphansResultResponseDto } from "./dto/admin-cache-delete-orphans-result-response.dto";
import type { AdminCacheItemDetailResponseDto } from "./dto/admin-cache-item-detail-response.dto";
import type { AdminCacheItemResponseDto } from "./dto/admin-cache-item-response.dto";
import type { AdminCacheListResultResponseDto } from "./dto/admin-cache-list-response.dto";
import type { AdminCacheResyncStaleResultResponseDto } from "./dto/admin-cache-resync-stale-result-response.dto";

/** An item with no library/game/book/music entry pointing at it, across every account. */
const ORPHAN_WHERE = { entries: { none: {} } } as const;

/** A work, season or episode that a review, list item or comment targets. */
const HAS_CONTENT = {
  OR: [
    { reviews: { some: {} } },
    { listItems: { some: {} } },
    { comments: { some: {} } },
  ],
} satisfies Prisma.WorkTargetWhereInput;

/**
 * What a purge deletes, re-checked by the DELETE itself: an item tracked,
 * watched or given content since the scan stays rather than failing the whole
 * statement on a Restrict foreign key (docs/adr/0003-data-model.md).
 */
const PURGEABLE_WHERE = {
  ...ORPHAN_WHERE,
  NOT: { workTarget: HAS_CONTENT },
} satisfies Prisma.GameItemWhereInput &
  Prisma.BookItemWhereInput &
  Prisma.MusicItemWhereInput &
  Prisma.PodcastItemWhereInput;

/** MEDIA's seasons and episodes go with it, so their content and viewings count too. */
const MEDIA_PURGEABLE_WHERE = {
  ...PURGEABLE_WHERE,
  seasons: {
    none: {
      OR: [
        { workTarget: HAS_CONTENT },
        {
          episodes: {
            some: {
              OR: [{ workTarget: HAS_CONTENT }, { watches: { some: {} } }],
            },
          },
        },
      ],
    },
  },
} satisfies Prisma.MediaItemWhereInput;

/** A podcast's episodes go with it, so their listens count too. */
const PODCAST_PURGEABLE_WHERE = {
  ...PURGEABLE_WHERE,
  episodes: { none: { listens: { some: {} } } },
} satisfies Prisma.PodcastItemWhereInput;

/** A cached item row as this service reads it — the fields all four models share, plus MEDIA's own. */
interface CacheRow {
  id: string;
  title: string;
  canonicalSource: string;
  lastSyncedAt: Date;
  createdAt: Date;
  updatedAt: Date;
  coverUrl: string | null;
  /** MEDIA's MediaType, part of its in-app path. */
  type?: MediaType;
  _count: { entries: number };
  externalIds: { source: string; externalId: string }[];
  /** MEDIA only, when the detail query includes them. */
  seasons?: {
    number: number;
    title: string | null;
    _count: { episodes: number };
  }[];
}

/**
 * The slice of a cached-item Prisma delegate this service calls. The four
 * models share these fields and relations (`entries`, `externalIds`), so
 * every query below is valid on each; their generated delegate types just
 * aren't assignable to one another, hence the cast in {@link domainModel}.
 */
interface CacheItemModel {
  findMany(args: object): Promise<CacheRow[]>;
  findUnique(args: object): Promise<CacheRow | null>;
  count(args: object): Promise<number>;
  deleteMany(args: object): Promise<{ count: number }>;
}

interface CacheDomainDelegate {
  model(db: PrismaService): unknown;
  /** The item's WorkTargetType, to find the content that targets it. */
  targetType: WorkTargetType;
  /** The purge's DELETE condition, {@link PURGEABLE_WHERE} or MEDIA's own. */
  purgeableWhere: object;
  detailPath(row: CacheRow, sourceId: string): string;
  forceRefresh(id: string): Promise<unknown>;
}

/** Ordering shared by every domain — the field names all exist on each model. */
function orderByFor(sort: AdminCacheSort) {
  switch (sort) {
    case "recent":
      return { createdAt: "desc" as const };
    case "title":
      return { title: "asc" as const };
    case "stale":
    default:
      return { lastSyncedAt: "asc" as const };
  }
}

/**
 * The on-demand catalogue cache, across its domains: list, inspect,
 * re-sync and prune. Each domain differs only by its {@link CacheDomainDelegate};
 * a new domain is one more entry there, not one more branch per action.
 */
@Injectable()
export class AdminCacheService {
  private readonly logger = new Logger(AdminCacheService.name);
  private readonly domains: Record<WorkDomain, CacheDomainDelegate>;

  constructor(
    private readonly prisma: PrismaService,
    mediaItems: MediaItemService,
    gameItems: GameItemService,
    bookItems: BookItemService,
    musicItems: MusicItemService,
    podcastItems: PodcastItemService,
  ) {
    this.domains = {
      MEDIA: {
        model: (db) => db.mediaItem,
        targetType: "MEDIA",
        purgeableWhere: MEDIA_PURGEABLE_WHERE,
        detailPath: (row, sourceId) =>
          workPath({ domain: "MEDIA", type: row.type!, sourceId }),
        forceRefresh: (id) => mediaItems.forceRefresh(id),
      },
      GAMES: {
        model: (db) => db.gameItem,
        targetType: "GAME",
        purgeableWhere: PURGEABLE_WHERE,
        detailPath: (_row, sourceId) => workPath({ domain: "GAMES", sourceId }),
        forceRefresh: (id) => gameItems.forceRefresh(id),
      },
      BOOKS: {
        model: (db) => db.bookItem,
        targetType: "BOOK",
        purgeableWhere: PURGEABLE_WHERE,
        detailPath: (_row, sourceId) => workPath({ domain: "BOOKS", sourceId }),
        forceRefresh: (id) => bookItems.forceRefresh(id),
      },
      MUSIC: {
        model: (db) => db.musicItem,
        targetType: "MUSIC",
        purgeableWhere: PURGEABLE_WHERE,
        detailPath: (_row, sourceId) => workPath({ domain: "MUSIC", sourceId }),
        forceRefresh: (id) => musicItems.forceRefresh(id),
      },
      PODCASTS: {
        model: (db) => db.podcastItem,
        targetType: "PODCAST",
        purgeableWhere: PODCAST_PURGEABLE_WHERE,
        detailPath: (_row, sourceId) =>
          workPath({ domain: "PODCASTS", sourceId }),
        forceRefresh: (id) => podcastItems.forceRefresh(id),
      },
    };
  }

  /**
   * Cached items for one domain, ordered by `sort` and optionally scoped to
   * orphans, plus the domain-wide stale/orphan subtotals that drive the bulk
   * actions (those counts ignore search/orphans so they reflect the whole domain).
   */
  async list(
    domain: WorkDomain,
    options: {
      search?: string;
      sort: AdminCacheSort;
      orphansOnly: boolean;
      skip: number;
      take: number;
    },
  ): Promise<AdminCacheListResultResponseDto> {
    const { skip, take } = options;
    const model = this.domainModel(domain);
    const where = {
      ...(options.search
        ? { title: { contains: options.search, mode: "insensitive" as const } }
        : {}),
      ...(options.orphansOnly ? ORPHAN_WHERE : {}),
    };

    const [rows, total, staleTotal, orphanTotal] = await Promise.all([
      model.findMany({
        where,
        orderBy: orderByFor(options.sort),
        skip,
        take,
        include: {
          externalIds: true,
          _count: { select: { entries: true } },
        },
      }),
      model.count({ where }),
      model.count({ where: { lastSyncedAt: { lt: this.staleBefore() } } }),
      model.count({ where: ORPHAN_WHERE }),
    ]);
    const locales =
      domain === "MEDIA"
        ? await this.translatedLocales(rows.map((r) => r.id))
        : new Map<string, string[]>();

    return {
      total,
      hasMore: skip + rows.length < total,
      staleTotal,
      orphanTotal,
      items: rows.map((r) => this.toDto(domain, r, locales.get(r.id))),
    };
  }

  /** Cache-state detail of one item (freshness, external ids, media seasons, in-app link). */
  async detail(
    domain: WorkDomain,
    id: string,
  ): Promise<AdminCacheItemDetailResponseDto> {
    const item = await this.domainModel(domain).findUnique({
      where: { id },
      include: {
        externalIds: true,
        _count: { select: { entries: true } },
        ...(domain === "MEDIA"
          ? {
              seasons: {
                orderBy: { number: "asc" },
                include: { _count: { select: { episodes: true } } },
              },
            }
          : {}),
      },
    });
    if (!item)
      throw new AppException(
        HttpStatus.NOT_FOUND,
        ErrorCode.AdminCacheItemNotFound,
      );

    const locales =
      domain === "MEDIA"
        ? await this.translatedLocales([item.id])
        : new Map<string, string[]>();

    return {
      ...this.toDto(domain, item, locales.get(item.id)),
      updatedAt: item.updatedAt.toISOString(),
      externalIds: item.externalIds.map((e) => ({
        source: e.source,
        externalId: e.externalId,
      })),
      seasons: (item.seasons ?? []).map((s) => ({
        number: s.number,
        title: s.title,
        episodeCount: s._count.episodes,
      })),
    };
  }

  /** Forces a re-sync from the canonical source, bypassing the 24h TTL. */
  async resync(domain: WorkDomain, id: string): Promise<void> {
    try {
      await this.domains[domain].forceRefresh(id);
    } catch (err) {
      this.logger.error(`Resync failed for ${domain}/${id}`, err);
      throw new AppException(
        HttpStatus.NOT_FOUND,
        ErrorCode.AdminCacheResyncFailed,
      );
    }
  }

  /** Re-syncs every stale (>24h) item in a domain in one pass. */
  async resyncStale(
    domain: WorkDomain,
  ): Promise<AdminCacheResyncStaleResultResponseDto> {
    const rows = await this.domainModel(domain).findMany({
      where: { lastSyncedAt: { lt: this.staleBefore() } },
      select: { id: true },
    });

    let resynced = 0;
    let failed = 0;

    for (const { id } of rows) {
      try {
        await this.domains[domain].forceRefresh(id);
        resynced++;
      } catch (err) {
        this.logger.error(`Bulk resync failed for ${domain}/${id}`, err);
        failed++;
      }
    }

    return { resynced, failed };
  }

  /**
   * Purges every orphaned (unreferenced) item in a domain — except ones that
   * still carry a review, list item, comment or (MEDIA) viewing, which their
   * Restrict foreign key protects: they are skipped (see `idsWithContent`).
   * Activity and chat cards don't hold a work: the first goes with it, the
   * second loses its link (docs/adr/0003-data-model.md).
   */
  async removeOrphans(
    domain: WorkDomain,
  ): Promise<AdminCacheDeleteOrphansResultResponseDto> {
    const model = this.domainModel(domain);
    const orphanIds = (
      await model.findMany({ where: ORPHAN_WHERE, select: { id: true } })
    ).map((o) => o.id);

    const withContent = await this.idsWithContent(domain, orphanIds);
    const deletable = orphanIds.filter((id) => !withContent.has(id));
    const { count } = await model.deleteMany({
      where: { id: { in: deletable }, ...this.domains[domain].purgeableWhere },
    });

    return { deleted: count, skipped: withContent.size };
  }

  /**
   * Deletes an orphaned cached item (no account references it). Referenced
   * items 409, and so does an item a review, list item, comment or (MEDIA)
   * viewing still targets: their Restrict foreign key would refuse the delete
   * (docs/adr/0003-data-model.md).
   */
  async remove(domain: WorkDomain, id: string): Promise<void> {
    const model = this.domainModel(domain);
    const item = await model.findUnique({
      where: { id },
      include: { _count: { select: { entries: true } } },
    });
    if (!item)
      throw new AppException(
        HttpStatus.NOT_FOUND,
        ErrorCode.AdminCacheItemNotFound,
      );

    if (item._count.entries > 0) throw referencedError();

    if ((await this.idsWithContent(domain, [id])).size > 0) {
      throw new AppException(
        HttpStatus.CONFLICT,
        ErrorCode.AdminCacheItemHasContent,
        undefined,
        "Reviews, list items, comments or viewings still reference this item — cannot delete",
      );
    }

    const { count } = await model.deleteMany({
      where: { id, ...this.domains[domain].purgeableWhere },
    });
    if (count === 0) throw referencedError();
  }

  private domainModel(domain: WorkDomain): CacheItemModel {
    return this.domains[domain].model(this.prisma) as CacheItemModel;
  }

  /**
   * Subset of `ids` with content on the work or, for MEDIA, on a season or
   * an episode, or a viewing of an episode.
   */
  private async idsWithContent(
    domain: WorkDomain,
    ids: string[],
  ): Promise<Set<string>> {
    if (ids.length === 0) return new Set();
    const { targetType } = this.domains[domain];
    const parentByTarget = new Map(
      ids.map((id) => [`${targetType}:${id}`, id]),
    );
    const targetGroups: { type: WorkTargetType; ids: string[] }[] = [
      { type: targetType, ids },
    ];

    const withViewings = new Set<string>();

    // MEDIA also checks content targeting its seasons and episodes, and their
    // viewings, because those child rows cascade with the cached media item.
    if (domain === "MEDIA") {
      const seasons = await this.prisma.season.findMany({
        where: { mediaItemId: { in: ids } },
        select: {
          id: true,
          mediaItemId: true,
          episodes: {
            select: { id: true, _count: { select: { watches: true } } },
          },
        },
      });
      const seasonIds: string[] = [];
      const episodeIds: string[] = [];

      for (const season of seasons) {
        seasonIds.push(season.id);
        parentByTarget.set(`SEASON:${season.id}`, season.mediaItemId);

        for (const episode of season.episodes) {
          episodeIds.push(episode.id);
          if (episode._count.watches > 0) withViewings.add(season.mediaItemId);
          parentByTarget.set(`EPISODE:${episode.id}`, season.mediaItemId);
        }
      }

      if (seasonIds.length)
        targetGroups.push({ type: "SEASON", ids: seasonIds });
      if (episodeIds.length)
        targetGroups.push({ type: "EPISODE", ids: episodeIds });
    }

    const where = {
      OR: targetGroups.map(({ type, ids: targetIds }) => ({
        targetType: type,
        targetId: { in: targetIds },
      })),
    };
    const [reviews, listItems, comments] = await Promise.all([
      this.prisma.review.findMany({
        where,
        select: { targetType: true, targetId: true },
      }),
      this.prisma.listItem.findMany({
        where,
        select: { targetType: true, targetId: true },
      }),
      this.prisma.comment.findMany({
        where,
        select: { targetType: true, targetId: true },
      }),
    ]);
    return new Set([
      ...withViewings,
      ...[...reviews, ...listItems, ...comments]
        .map((row) => parentByTarget.get(`${row.targetType}:${row.targetId}`))
        .filter((id): id is string => id !== undefined),
    ]);
  }

  /**
   * MEDIA items' cached locales, keyed by id — the base row's own language
   * ("en") plus whatever MediaItemTranslation rows exist for each.
   */
  private async translatedLocales(
    mediaItemIds: string[],
  ): Promise<Map<string, string[]>> {
    if (mediaItemIds.length === 0) return new Map();

    const rows = await this.prisma.mediaItemTranslation.findMany({
      where: { mediaItemId: { in: mediaItemIds } },
      select: { mediaItemId: true, locale: true },
    });

    const byItem = new Map<string, string[]>();
    for (const id of mediaItemIds) byItem.set(id, ["en"]);
    for (const row of rows) byItem.get(row.mediaItemId)?.push(row.locale);
    return byItem;
  }

  private staleBefore(): Date {
    return new Date(Date.now() - CATALOG_SYNC_TTL_MS);
  }

  private toDto(
    domain: WorkDomain,
    item: CacheRow,
    cachedLocales: string[] = [],
  ): AdminCacheItemResponseDto {
    const sourceId = canonicalExternalId(
      { canonicalSource: item.canonicalSource },
      item.externalIds,
      item.externalIds[0]?.externalId ?? "",
    );
    return {
      id: item.id,
      domain,
      title: item.title,
      coverUrl: item.coverUrl,
      canonicalSource: item.canonicalSource,
      lastSyncedAt: item.lastSyncedAt.toISOString(),
      createdAt: item.createdAt.toISOString(),
      referenceCount: item._count.entries,
      stale: !isCatalogFresh(item.lastSyncedAt),
      cachedLocales,
      detailPath: this.domains[domain].detailPath(item, sourceId),
    };
  }
}

function referencedError(): AppException {
  return new AppException(
    HttpStatus.CONFLICT,
    ErrorCode.AdminCacheItemReferenced,
    undefined,
    "Referenced by at least one account — cannot delete",
  );
}
