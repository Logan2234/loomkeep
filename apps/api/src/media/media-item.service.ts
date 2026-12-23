import type { CatalogSource, MediaType } from "@loomkeep/shared/enums";
import { Domain } from "@loomkeep/shared/enums";
import { Injectable, Logger } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { Cron, CronExpression } from "@nestjs/schedule";
import { Prisma, type MediaItem } from "@prisma/client";
import {
  assertSomeRefreshed,
  CATALOG_SYNC_TTL_MS,
  isCatalogFresh,
  notFailedSince,
  summarizeRefresh,
  type RefreshOutcome,
} from "../common/catalog-sync.util";
import { mapWithConcurrency } from "../common/concurrency.util";
import { DAY_MS } from "../common/date.util";
import { isUniqueViolation } from "../common/prisma-error.util";
import { isDomainOffered } from "../instance-settings/instance-domains";
import { JOB_KEYS } from "../jobs/job-keys";
import {
  JOB_SKIPPED,
  JobRunService,
  type JobSkipped,
} from "../jobs/job-run.service";
import { PrismaService } from "../prisma/prisma.service";
import type { MediaDetails } from "./media-details.types";
import type {
  CatalogProvider,
  ProviderEpisode,
  ProviderMediaDetails,
  ProviderSeason,
  ProviderStreamingOffer,
} from "./providers/provider.types";
import { TmdbProvider } from "./providers/tmdb.provider";
import { SagaSyncService } from "./saga-sync.service";

// A cached media referenced by users is refreshed at most once a day.

// Upper bound on how many stale media items one cron execution refreshes.
// The cron runs every 6h; at this cap and the concurrency below, a full
// batch (even at the ~1req/s TMDB throttle floor) finishes well
// within that window with headroom to spare, instead of an unbounded run
// growing without limit as the tracked catalog grows.
const MAX_REFRESHED_PER_RUN = 500;

// Low concurrency on purpose: it just lets a few independent media items
// overlap their network latency instead of refreshing one at a time.
const REFRESH_CONCURRENCY = 3;

// An ended or canceled series or anime gets no new episodes and, unlike
// films, has no saga whose sequel must be spotted the same day: a week is
// enough to catch a revival or a late fix. TMDB's own status strings.
const ENDED_SERIES_SYNC_TTL_MS = 7 * DAY_MS;
const ENDED_SERIES_STATUSES = ["Ended", "Canceled"];

// Episode rows whose provider fields actually changed, updated at a time.
// Matches REFRESH_CONCURRENCY above: same pool, same reason to bound it.
const EPISODE_UPDATE_CONCURRENCY = 3;

// The language the base MediaItem row's own title/overview/genres are always
// fetched in (providers default to English when no `lang` is passed). Only
// non-default locales ever get a MediaItemTranslation row — a translation
// for the default locale would just duplicate the base row.
const DEFAULT_LOCALE = "en";

/**
 * The types a work of `type` may be stored under: a TMDB show is a SERIES or
 * an ANIME (never both), so a lookup by either finds it.
 */
export function storedTypesFor(type: MediaType): MediaType[] {
  return type === "MOVIE" ? ["MOVIE"] : ["SERIES", "ANIME"];
}

export interface MediaTranslation {
  title: string;
  overview: string | null;
  genres: string[];
}

/**
 * An episode nothing points at: no watch, and no WorkTarget row, which
 * reviews, comments, list items and the rest create on first use. Repeated
 * in the delete itself, so one watched meanwhile stays.
 */
const UNREFERENCED_EPISODE = {
  watches: { none: {} },
  workTarget: { is: null },
} satisfies Prisma.EpisodeWhereInput;

const UNREFERENCED_SEASON = {
  workTarget: { is: null },
  episodes: { none: { NOT: UNREFERENCED_EPISODE } },
} satisfies Prisma.SeasonWhereInput;

@Injectable()
export class MediaItemService {
  private readonly logger = new Logger(MediaItemService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly tmdbProvider: TmdbProvider,
    private readonly jobRuns: JobRunService,
    private readonly sagas: SagaSyncService,
    private readonly config: ConfigService,
  ) {}

  /**
   * Every 6h: re-sync tracked (non-dropped) media whose cache is stale, so
   * newly announced episodes reach the DB before the notification scan looks
   * for them. One upsert per distinct MediaItem, regardless of follower count.
   * Films get their saga re-read on the same pass, which is how a newly
   * announced sequel is spotted.
   */
  @Cron(CronExpression.EVERY_6_HOURS, { name: JOB_KEYS.MEDIA_REFRESH_STALE })
  async refreshStale(): Promise<number | JobSkipped> {
    // A domain the instance no longer offers may have lost its catalogue key.
    if (!isDomainOffered(this.config, Domain.MEDIA)) return 0;
    const run = await this.jobRuns.record(
      JOB_KEYS.MEDIA_REFRESH_STALE,
      async () => assertSomeRefreshed(await this.runRefreshStale(), "media"),
      summarizeRefresh("media item"),
    );
    return run === JOB_SKIPPED ? run : run.refreshed;
  }

  private async runRefreshStale(): Promise<RefreshOutcome> {
    const now = Date.now();
    const items = await this.prisma.mediaItem.findMany({
      where: {
        entries: { some: { status: { not: "DROPPED" } } },
        AND: [notFailedSince(new Date(now - CATALOG_SYNC_TTL_MS))],
        // Spelled as positives: a NOT over `status` would drop the rows
        // where it is null.
        OR: [
          { lastSyncedAt: { lt: new Date(now - ENDED_SERIES_SYNC_TTL_MS) } },
          {
            lastSyncedAt: { lt: new Date(now - CATALOG_SYNC_TTL_MS) },
            OR: [
              { type: "MOVIE" },
              { status: null },
              { status: { notIn: ENDED_SERIES_STATUSES } },
            ],
          },
        ],
      },
      // Most stale first, so a catalog bigger than MAX_REFRESHED_PER_RUN
      // never starves the items that have been waiting the longest.
      orderBy: { lastSyncedAt: "asc" },
      take: MAX_REFRESHED_PER_RUN,
      include: { externalIds: true },
    });

    const outcomes = await mapWithConcurrency(
      items,
      REFRESH_CONCURRENCY,
      async (item): Promise<boolean> => {
        const sourceId = item.externalIds.find(
          (ext) => ext.source === item.canonicalSource,
        )?.externalId;

        if (!sourceId) {
          this.logger.error(
            `Media ${item.id} has no ${item.canonicalSource} id to refresh from`,
          );
          return false;
        }

        try {
          await this.upsertFromSource(
            item.canonicalSource as CatalogSource,
            sourceId,
            item.type as MediaType,
          );
        } catch (err) {
          this.logger.error(`Refresh failed for media ${item.id}`, err);
          return false;
        }

        if (item.type === "MOVIE") {
          try {
            await this.sagas.sync(item.type as MediaType, sourceId);
          } catch (err) {
            this.logger.warn(`Saga sync failed for media ${item.id}`, err);
          }
        }

        return true;
      },
    );

    const failedIds = items.flatMap((item, i) => (outcomes[i] ? [] : item.id));
    await this.prisma.mediaItem.updateMany({
      where: { id: { in: failedIds } },
      data: { syncFailedAt: new Date() },
    });
    const refreshed = items.length - failedIds.length;

    if (refreshed > 0) {
      this.logger.log(
        `Refreshed ${refreshed}/${items.length} stale media item(s)`,
      );
    }

    return { refreshed, failed: failedIds.length };
  }

  /** Admin-triggered re-sync: refetches from the canonical source, bypassing the TTL. */
  async forceRefresh(mediaItemId: string): Promise<MediaItem> {
    const item = await this.prisma.mediaItem.findUniqueOrThrow({
      where: { id: mediaItemId },
      include: { externalIds: true },
    });
    const sourceId = item.externalIds.find(
      (ext) => ext.source === item.canonicalSource,
    )?.externalId;

    if (!sourceId) {
      throw new Error(`Media ${mediaItemId} has no ${item.canonicalSource} id`);
    }

    const source = item.canonicalSource as CatalogSource;
    // No `lang` here either — see the note in upsertFromSource().
    const details = await this.providerFor(source).getDetails(
      sourceId,
      item.type as MediaType,
    );
    return this.refresh(
      source,
      sourceId,
      mediaItemId,
      item.type as MediaType,
      details,
    );
  }

  // TMDB is the only media catalogue; callers still name the source they read.
  providerFor(_source: CatalogSource): CatalogProvider {
    return this.tmdbProvider;
  }

  /**
   * The title/overview/genres for `mediaItemId` in `locale`, when it's not
   * the default (English) locale already carried by the base row. Fetches
   * live and persists a new MediaItemTranslation row the first time this
   * locale is requested for this item; every later call (including the next
   * scheduled refresh — see `refresh()`) reuses/updates that same row.
   */
  async translationFor(
    mediaItemId: string,
    source: CatalogSource,
    sourceId: string,
    type: MediaType,
    locale: string,
  ): Promise<MediaTranslation | null> {
    if (locale === DEFAULT_LOCALE) return null;

    const existing = await this.prisma.mediaItemTranslation.findUnique({
      where: { mediaItemId_locale: { mediaItemId, locale } },
    });
    if (existing) return existing;

    const details = await this.providerFor(source).getDetails(
      sourceId,
      type,
      locale,
    );
    const translation = await this.prisma.mediaItemTranslation.upsert({
      where: { mediaItemId_locale: { mediaItemId, locale } },
      update: this.translationFields(details),
      create: { mediaItemId, locale, ...this.translationFields(details) },
    });
    await this.storeSeasonTranslations(mediaItemId, locale, details);
    return translation;
  }

  /**
   * Season and episode titles/synopses from a localized fetch, stored next
   * to the base (English) rows. Episodes are rewritten in one go per locale
   * — one delete and one insert, whatever the show's length.
   */
  private async storeSeasonTranslations(
    mediaItemId: string,
    locale: string,
    details: ProviderMediaDetails,
  ): Promise<void> {
    if (details.seasons.length === 0) return;

    const stored = await this.prisma.season.findMany({
      where: { mediaItemId },
      select: {
        id: true,
        number: true,
        title: true,
        overview: true,
        episodes: { select: { id: true, number: true, title: true } },
      },
    });
    const byNumber = new Map(stored.map((s) => [s.number, s]));

    const episodeRows: Prisma.EpisodeTranslationCreateManyInput[] = [];

    for (const season of details.seasons) {
      const base = byNumber.get(season.number);
      if (!base) continue;

      const fields = {
        title: localizedText(season.title, base.title),
        overview: localizedText(season.overview, base.overview),
      };
      await this.prisma.seasonTranslation.upsert({
        where: { seasonId_locale: { seasonId: base.id, locale } },
        update: fields,
        create: { seasonId: base.id, locale, ...fields },
      });

      const episodes = new Map(base.episodes.map((e) => [e.number, e]));

      for (const episode of season.episodes) {
        const target = episodes.get(episode.number);
        if (!target) continue;
        const title = localizedEpisodeTitle(episode.title, target.title);
        const overview = episode.overview?.trim() || null;

        if (title || overview) {
          episodeRows.push({ episodeId: target.id, locale, title, overview });
        }
      }
    }

    const episodeIds = stored.flatMap((s) => s.episodes.map((e) => e.id));
    await this.prisma.$transaction([
      this.prisma.episodeTranslation.deleteMany({
        where: { locale, episodeId: { in: episodeIds } },
      }),
      // A concurrent first view in the same locale inserts the same rows
      // between this delete and insert: skip them instead of failing on P2002.
      this.prisma.episodeTranslation.createMany({
        data: episodeRows,
        skipDuplicates: true,
      }),
    ]);
  }

  /**
   * Titles already cached in `locale` for the given media items, keyed by
   * mediaItemId — a batched read for list views. Deliberately does NOT fetch
   * live for items with no translation yet: a list can hold dozens of items,
   * and lazily populating one requires a live provider call (see
   * `translationFor`), which only happens from the detail page. A title
   * missing here just means the caller falls back to the base (English)
   * title until someone views that item's detail page in this locale.
   */
  async translatedTitles(
    mediaItemIds: string[],
    locale: string,
  ): Promise<Map<string, string>> {
    if (locale === DEFAULT_LOCALE || mediaItemIds.length === 0)
      return new Map();

    const rows = await this.prisma.mediaItemTranslation.findMany({
      where: { mediaItemId: { in: mediaItemIds }, locale },
      select: { mediaItemId: true, title: true },
    });
    return new Map(rows.map((r) => [r.mediaItemId, r.title]));
  }

  /**
   * Live details straight from the provider — nothing is persisted.
   * `lang`: the signed-in user's locale, when known.
   */
  async getLiveDetails(
    source: CatalogSource,
    sourceId: string,
    type: MediaType,
    lang?: string,
  ): Promise<MediaDetails> {
    const details = await this.providerFor(source).getDetails(
      sourceId,
      type,
      lang,
    );
    return {
      ...details.summary,
      overview: details.overview,
      backdropUrl: details.backdropUrl,
      genres: details.genres,
      status: details.status,
      releaseDate: details.releaseDate,
      movieReleaseDates: details.movieReleaseDates ?? [],
      runtimeMin: details.runtimeMin,
      seasons: details.seasons.map((season) => ({
        id: null,
        number: season.number,
        title: season.title,
        overview: season.overview,
        coverUrl: season.coverUrl,
        airDate: season.airDate,
        voteAverage: season.voteAverage,
        episodes: season.episodes.map((episode) => ({
          id: null,
          number: episode.number,
          title: episode.title,
          airDate: episode.airDate,
          runtimeMin: episode.runtimeMin,
          overview: episode.overview,
          stillUrl: episode.stillUrl,
          voteAverage: episode.voteAverage,
          voteCount: episode.voteCount,
        })),
      })),
    };
  }

  /**
   * On-demand cache entry point: called when a user starts referencing a media
   * (track, wishlist…). Fetches from the canonical source and persists the
   * media with its external IDs, seasons and episodes.
   */
  async upsertFromSource(
    source: CatalogSource,
    sourceId: string,
    type: MediaType,
  ): Promise<MediaItem> {
    const existingRef = await this.prisma.mediaExternalId.findFirst({
      where: {
        source,
        externalId: sourceId,
        type: { in: storedTypesFor(type) },
      },
      include: { mediaItem: true },
    });

    if (
      existingRef &&
      (type !== "MOVIE" || existingRef.mediaItem.movieReleaseDates !== null) &&
      isCatalogFresh(existingRef.mediaItem.lastSyncedAt)
    ) {
      return existingRef.mediaItem;
    }

    // Deliberately no `lang` here: the base MediaItem row must always be
    // DEFAULT_LOCALE ("en"), never a translation — translationFor()/
    // getMediaDetail() only skip the MediaItemTranslation lookup for that
    // locale because this call site guarantees it's what's actually stored.
    // Passing `lang` through here would silently break that guarantee.
    let details: ProviderMediaDetails;

    try {
      details = await this.providerFor(source).getDetails(sourceId, type);
    } catch (err) {
      // A provider outage or rate limit mustn't block tracking a work the
      // cache already holds: the stale copy serves until the next refresh.
      if (!existingRef) throw err;
      this.logger.warn(
        `${source} ${sourceId} unavailable, serving the cached copy`,
        err,
      );
      return existingRef.mediaItem;
    }

    // The caller's type is a hint: a TMDB show is a series or an anime as
    // TMDB classifies it now, and is stored under that type only.
    const storedType = type === "MOVIE" ? type : details.summary.type;

    if (existingRef) {
      if (existingRef.mediaItem.type !== storedType) {
        await this.retype(existingRef.mediaItemId, storedType);
      }

      return this.refresh(
        source,
        sourceId,
        existingRef.mediaItemId,
        storedType,
        details,
      );
    }

    try {
      return await this.createFresh(source, storedType, details);
    } catch (err) {
      // Two requests can reach here for the same uncached media — a double
      // click, two tabs, or an import resolving titles in parallel — since the
      // lookup above and this insert are seconds apart across a provider call.
      // The loser of that race violates MediaExternalId's unique constraint;
      // the winner's row is exactly what it was about to create, so adopt it
      // instead of failing the user's request with a 500.
      if (!isUniqueViolation(err)) throw err;

      const winner = await this.prisma.mediaExternalId.findUnique({
        where: {
          source_externalId_type: {
            source,
            externalId: sourceId,
            type: storedType,
          },
        },
        include: { mediaItem: true },
      });
      if (winner) return winner.mediaItem;
      throw err;
    }
  }

  /** A show TMDB now files the other side of the series/anime line. */
  private async retype(mediaItemId: string, type: MediaType): Promise<void> {
    await this.prisma.$transaction([
      this.prisma.mediaItem.update({
        where: { id: mediaItemId },
        data: { type },
      }),
      this.prisma.mediaExternalId.updateMany({
        where: { mediaItemId },
        data: { type },
      }),
    ]);
  }

  private async createFresh(
    source: CatalogSource,
    type: MediaType,
    details: ProviderMediaDetails,
  ): Promise<MediaItem> {
    return this.prisma.mediaItem.create({
      data: {
        ...this.baseFields(details),
        type: type,
        canonicalSource: source,
        streamingOffers: details.streamingOffers?.length
          ? { createMany: { data: details.streamingOffers } }
          : undefined,
        externalIds: {
          create: details.externalIds.map((ext) => ({
            source: ext.source,
            externalId: ext.externalId,
            type,
          })),
        },
        seasons: {
          create: details.seasons.map((season) => ({
            number: season.number,
            ...seasonFields(season),
            episodes: {
              create: season.episodes.map((episode) => ({
                number: episode.number,
                ...episodeFields(episode),
              })),
            },
          })),
        },
      },
    });
  }

  private async refresh(
    source: CatalogSource,
    sourceId: string,
    mediaItemId: string,
    type: MediaType,
    details: ProviderMediaDetails,
  ): Promise<MediaItem> {
    // Marked fresh only once seasons and episodes are in (below): stamped
    // first, a failure midway left episodes missing for a whole TTL.
    const { lastSyncedAt, syncFailedAt, ...fields } = this.baseFields(details);
    await this.prisma.mediaItem.update({
      where: { id: mediaItemId },
      data: fields,
    });
    await this.replaceStreamingOffers(mediaItemId, details.streamingOffers);

    for (const ext of details.externalIds) {
      await this.prisma.mediaExternalId.upsert({
        where: {
          source_externalId_type: {
            source: ext.source,
            externalId: ext.externalId,
            type,
          },
        },
        update: { mediaItemId },
        create: {
          mediaItemId,
          source: ext.source,
          externalId: ext.externalId,
          type,
        },
      });
    }

    for (const season of details.seasons) {
      const storedSeason = await this.prisma.season.upsert({
        where: { mediaItemId_number: { mediaItemId, number: season.number } },
        update: seasonFields(season),
        create: {
          mediaItemId,
          number: season.number,
          ...seasonFields(season),
        },
      });

      await this.syncEpisodes(storedSeason.id, season.episodes);
    }

    if (details.allSeasonsRead) {
      await this.prisma.season.deleteMany({
        where: {
          mediaItemId,
          number: { notIn: details.seasons.map((season) => season.number) },
          ...UNREFERENCED_SEASON,
        },
      });
    }

    const item = await this.prisma.mediaItem.update({
      where: { id: mediaItemId },
      data: { lastSyncedAt, syncFailedAt },
    });

    // Refresh whatever locale translations already exist, on this same
    // cycle — see the note on MediaItemTranslation in the Prisma schema.
    const translations = await this.prisma.mediaItemTranslation.findMany({
      where: { mediaItemId },
      select: { locale: true },
    });

    for (const { locale } of translations) {
      try {
        const localized = await this.providerFor(source).getDetails(
          sourceId,
          type,
          locale,
        );
        await this.prisma.mediaItemTranslation.update({
          where: { mediaItemId_locale: { mediaItemId, locale } },
          data: this.translationFields(localized),
        });
        await this.storeSeasonTranslations(mediaItemId, locale, localized);
      } catch (err) {
        this.logger.error(
          `Translation refresh failed for media ${mediaItemId} (${locale})`,
          err,
        );
      }
    }

    return item;
  }

  /**
   * Brings one season's episodes in line with the provider in a fixed number
   * of queries: read what's stored, insert what's missing, and update only
   * the rows where one of the provider's fields actually moved.
   *
   * It used to be one upsert per episode, strictly sequential — thousands of
   * round-trips for a long-running series, on a path taken both by the
   * 6-hourly cron and by upsertEntry on a synchronous user request. The
   * common case (nothing changed since the last sync) now costs one read.
   *
   * An episode the source no longer lists goes, unless something points at
   * it (a watch, a review, a comment…): those keep their target. A season
   * sent empty is left as it is, as a read gone wrong more likely than a
   * season emptied.
   */
  private async syncEpisodes(
    seasonId: string,
    episodes: ProviderEpisode[],
  ): Promise<void> {
    if (episodes.length === 0) return;

    const stored = await this.prisma.episode.findMany({
      where: { seasonId },
      select: {
        number: true,
        title: true,
        airDate: true,
        runtimeMin: true,
        overview: true,
        stillUrl: true,
        voteAverage: true,
        voteCount: true,
        episodeType: true,
      },
    });
    const byNumber = new Map(stored.map((e) => [e.number, e]));
    const listed = new Set(episodes.map((episode) => episode.number));

    const toCreate: Prisma.EpisodeCreateManyInput[] = [];
    const toUpdate: ({ number: number } & EpisodeFields)[] = [];

    for (const episode of episodes) {
      const fields = episodeFields(episode);
      const current = byNumber.get(episode.number);

      if (!current) {
        toCreate.push({ seasonId, number: episode.number, ...fields });
      } else if (episodeChanged(current, fields)) {
        toUpdate.push({ number: episode.number, ...fields });
      }
    }

    if (toCreate.length > 0) {
      // skipDuplicates: a concurrent refresh of the same media can insert the
      // same episodes between the read above and this write — the same race
      // upsertFromSource already adopts rather than fails on.
      await this.prisma.episode.createMany({
        data: toCreate,
        skipDuplicates: true,
      });
    }

    // Bounded rather than Promise.all: a provider-wide retitling (or a first
    // sync after a listing overhaul) can touch every episode at once, and an
    // unbounded fan-out would empty the connection pool.
    await mapWithConcurrency(
      toUpdate,
      EPISODE_UPDATE_CONCURRENCY,
      ({ number, ...fields }) =>
        this.prisma.episode.update({
          where: { seasonId_number: { seasonId, number } },
          data: fields,
        }),
    );

    if (stored.some((episode) => !listed.has(episode.number))) {
      await this.prisma.episode.deleteMany({
        where: {
          seasonId,
          number: { notIn: [...listed] },
          ...UNREFERENCED_EPISODE,
        },
      });
    }
  }

  private baseFields(details: ProviderMediaDetails) {
    return {
      title: details.summary.title,
      coverUrl: details.summary.coverUrl,
      backdropUrl: details.backdropUrl,
      overview: details.overview,
      releaseDate: details.releaseDate ? new Date(details.releaseDate) : null,
      movieReleaseDates: (details.movieReleaseDates ?? []).map((r) => ({
        ...r,
      })),
      status: details.status,
      genres: details.genres,
      originCountries: details.originCountries,
      runtimeMin: details.runtimeMin,
      isAdult: details.summary.isAdult,
      ...(details.streamingOffers ? { offersSyncedAt: new Date() } : {}),
      lastSyncedAt: new Date(),
      syncFailedAt: null,
    };
  }

  /** A source that said nothing about offers leaves the stored ones be. */
  private async replaceStreamingOffers(
    mediaItemId: string,
    offers: ProviderStreamingOffer[] | undefined,
  ): Promise<void> {
    if (!offers) return;
    await this.prisma.$transaction([
      this.prisma.mediaStreamingOffer.deleteMany({ where: { mediaItemId } }),
      this.prisma.mediaStreamingOffer.createMany({
        data: offers.map((offer) => ({ mediaItemId, ...offer })),
      }),
    ]);
  }

  private translationFields(details: ProviderMediaDetails): MediaTranslation {
    return {
      title: details.summary.title,
      overview: details.overview,
      genres: details.genres,
    };
  }
}

function seasonFields(season: ProviderSeason) {
  return {
    title: season.title,
    overview: season.overview,
    coverUrl: season.coverUrl,
    airDate: season.airDate ? new Date(season.airDate) : null,
    voteAverage: season.voteAverage,
  };
}

// Every provider field the episode row mirrors; `airDate` is compared by
// time, the rest by value.
const EPISODE_FIELDS = [
  "title",
  "runtimeMin",
  "overview",
  "stillUrl",
  "voteAverage",
  "voteCount",
  "episodeType",
] as const;

type EpisodeFields = Pick<
  Prisma.EpisodeCreateManyInput,
  (typeof EPISODE_FIELDS)[number]
> & { airDate: Date | null };

function episodeFields(episode: ProviderEpisode): EpisodeFields {
  return {
    title: episode.title,
    airDate: episode.airDate ? new Date(episode.airDate) : null,
    runtimeMin: episode.runtimeMin,
    overview: episode.overview,
    stillUrl: episode.stillUrl,
    voteAverage: episode.voteAverage,
    voteCount: episode.voteCount,
    episodeType: episode.episodeType,
  };
}

function episodeChanged(current: EpisodeFields, next: EpisodeFields): boolean {
  return (
    current.airDate?.getTime() !== next.airDate?.getTime() ||
    EPISODE_FIELDS.some((field) => current[field] !== next[field])
  );
}

/** A localized text worth storing: present, and not just the English one again. */
function localizedText(
  localized: string | null,
  base: string | null,
): string | null {
  const text = localized?.trim() || null;
  return text && text !== base ? text : null;
}

// What TMDB answers for an episode with no title in the requested language
// ("Épisode 5", "Episodio 5"): a placeholder, never worth replacing the
// English title with.
const GENERIC_EPISODE_TITLE = /^(episode|épisode|episodio)\s+\d+$/iu;

function localizedEpisodeTitle(
  localized: string | null,
  base: string | null,
): string | null {
  const text = localizedText(localized, base);
  return text && !GENERIC_EPISODE_TITLE.test(text) ? text : null;
}
