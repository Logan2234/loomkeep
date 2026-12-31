import { Domain, type PodcastSource } from "@loomkeep/shared/enums";
import { Injectable, Logger } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { Cron } from "@nestjs/schedule";
import type { PodcastEpisode, PodcastItem } from "@prisma/client";
import { chunk } from "../common/array.util";
import {
  assertSomeRefreshed,
  CATALOG_SYNC_TTL_MS,
  isCatalogFresh,
  notFailedSince,
  type RefreshOutcome,
  summarizeRefresh,
} from "../common/catalog-sync.util";
import { DAY_MS, HOUR_MS } from "../common/date.util";
import { ExpiringCache } from "../common/expiring-cache.util";
import { canonicalExternalId } from "../common/external-id.util";
import { isUniqueViolation } from "../common/prisma-error.util";
import { searchKey } from "../common/search-key.util";
import { isDomainOffered } from "../instance-settings/instance-domains";
import { JOB_KEYS } from "../jobs/job-keys";
import {
  JOB_SKIPPED,
  JobRunService,
  type JobSkipped,
} from "../jobs/job-run.service";
import { PrismaService } from "../prisma/prisma.service";
import type { PodcastDetails } from "./dto/podcast-detail-response.dto";
import type { PodcastSummaryResponseDto } from "./dto/podcast-summary-response.dto";
import { podcastCoverUrl } from "./podcast-cover.util";
import {
  MAX_SHOWS_PER_CALL,
  PodcastIndexProvider,
} from "./providers/podcast-index.provider";
import type {
  ProviderPodcastDetails,
  ProviderPodcastEpisode,
} from "./providers/podcast-provider.types";

// Podcast Index publishes no rate limit and asks for a sound cache: one show
// at a time, 200 a run, four runs a day.
const MAX_REFRESHED_PER_RUN = 200;

// As lazy as the books' and albums' refresh: it only brings corrections, new
// episodes come with the hourly check.
const BACKGROUND_SYNC_TTL_MS = 7 * DAY_MS;

/** Between two full reads of a show's episodes, a refresh asks only for the recent ones. */
const EPISODES_FULL_SYNC_MS = 7 * DAY_MS;

/** How far back a refresh between two full reads looks, for late corrections. */
const EPISODES_RECENT_MS = 30 * DAY_MS;

/** After a failed read, how long a show's page goes without asking again. */
const RETRY_AFTER_MS = HOUR_MS;

/** Enough to tell what an untracked show is like. */
export const PREVIEW_EPISODES = 20;

/** How many shows the starter deck can deal in one language. */
const MAX_TRENDING = 200;

const LIVE_CACHE_TTL_MS = DAY_MS;
const LIVE_CACHE_MAX_ENTRIES = 500;

@Injectable()
export class PodcastItemService {
  private readonly logger = new Logger(PodcastItemService.name);
  private readonly searches = new ExpiringCache<PodcastSummaryResponseDto[]>(
    LIVE_CACHE_TTL_MS,
    LIVE_CACHE_MAX_ENTRIES,
  );

  private readonly details = new ExpiringCache<ProviderPodcastDetails>(
    LIVE_CACHE_TTL_MS,
    LIVE_CACHE_MAX_ENTRIES,
  );

  private readonly previews = new ExpiringCache<ProviderPodcastEpisode[]>(
    LIVE_CACHE_TTL_MS,
    LIVE_CACHE_MAX_ENTRIES,
  );

  private readonly rankings = new ExpiringCache<number[]>(
    LIVE_CACHE_TTL_MS,
    LIVE_CACHE_MAX_ENTRIES,
  );

  private readonly trendingPages = new ExpiringCache<
    PodcastSummaryResponseDto[]
  >(LIVE_CACHE_TTL_MS, LIVE_CACHE_MAX_ENTRIES);

  constructor(
    private readonly prisma: PrismaService,
    private readonly podcastIndex: PodcastIndexProvider,
    private readonly jobRuns: JobRunService,
    private readonly config: ConfigService,
  ) {}

  /** Every 6h: re-sync tracked shows whose cache is older than a week. */
  @Cron("0 2-23/6 * * *", { name: JOB_KEYS.PODCASTS_REFRESH_STALE })
  async refreshStale(): Promise<number | JobSkipped> {
    if (!isDomainOffered(this.config, Domain.PODCASTS)) return 0;
    const run = await this.jobRuns.record(
      JOB_KEYS.PODCASTS_REFRESH_STALE,
      async () => assertSomeRefreshed(await this.runRefreshStale(), "podcast"),
      summarizeRefresh("podcast"),
    );
    return run === JOB_SKIPPED ? run : run.refreshed;
  }

  private async runRefreshStale(): Promise<RefreshOutcome> {
    const staleBefore = new Date(Date.now() - BACKGROUND_SYNC_TTL_MS);
    const failedBefore = new Date(Date.now() - CATALOG_SYNC_TTL_MS);
    const items = await this.prisma.podcastItem.findMany({
      where: {
        lastSyncedAt: { lt: staleBefore },
        AND: [notFailedSince(failedBefore)],
        entries: { some: { status: { not: "DROPPED" } } },
      },
      orderBy: { lastSyncedAt: "asc" },
      take: MAX_REFRESHED_PER_RUN,
      select: { id: true },
    });

    const failedIds: string[] = [];

    for (const item of items) {
      try {
        await this.refresh(item.id, false);
      } catch (err) {
        this.logger.error(`Refresh failed for podcast ${item.id}`, err);
        failedIds.push(item.id);
      }
    }

    await this.prisma.podcastItem.updateMany({
      where: { id: { in: failedIds } },
      data: { syncFailedAt: new Date() },
    });
    return {
      refreshed: items.length - failedIds.length,
      failed: failedIds.length,
    };
  }

  /**
   * Every hour, before the release scan: an episode comes out unannounced,
   * and the refresh above would bring it up to a week late. One call tells
   * which of several shows have news, and only those are read.
   */
  @Cron("45 * * * *", { name: JOB_KEYS.PODCASTS_NEW_EPISODES })
  async checkNewEpisodes(): Promise<number | JobSkipped> {
    if (!isDomainOffered(this.config, Domain.PODCASTS)) return 0;
    const run = await this.jobRuns.record(
      JOB_KEYS.PODCASTS_NEW_EPISODES,
      () => this.runCheckNewEpisodes(),
      ({ checked, updated, unanswered, failed }) =>
        [
          `${checked} podcast(s) checked, ${updated} with new episodes`,
          unanswered > 0 && `${unanswered} without an answer`,
          failed > 0 && `${failed} failed`,
        ]
          .filter(Boolean)
          .join(", "),
    );
    return run === JOB_SKIPPED ? run : run.updated;
  }

  private async runCheckNewEpisodes() {
    const items = await this.prisma.podcastItem.findMany({
      where: { entries: { some: { status: { not: "DROPPED" } } } },
      include: { externalIds: true },
    });
    const newestStored = new Map(
      (
        await this.prisma.podcastEpisode.groupBy({
          by: ["podcastItemId"],
          where: { podcastItemId: { in: items.map((item) => item.id) } },
          _max: { publishedAt: true },
        })
      ).map((row) => [row.podcastItemId, row._max.publishedAt!]),
    );
    const outcome = { checked: 0, updated: 0, unanswered: 0, failed: 0 };
    let lastError: unknown;

    for (const batch of chunk(items, MAX_SHOWS_PER_CALL)) {
      const shows = batch.map((item) => ({
        ...item,
        sourceId: canonicalExternalId(item, item.externalIds),
      }));
      let dates: Map<string, Date>;

      try {
        dates = await this.podcastIndex.newestEpisodeDates(
          shows.map((show) => show.sourceId),
        );
      } catch (err) {
        this.logger.error(`Checking ${batch.length} podcasts failed`, err);
        lastError = err;
        outcome.failed += batch.length;
        continue;
      }

      for (const show of shows) {
        const newest = dates.get(show.sourceId);

        if (newest) outcome.checked++;
        else {
          outcome.unanswered++;
          await this.refreshUnanswered(show);
        }

        if (!newest || !hasNews(show, newest, newestStored.get(show.id)))
          continue;

        try {
          const created = await this.syncEpisodes(show, show.sourceId);
          await this.prisma.podcastItem.update({
            where: { id: show.id },
            data: { latestEpisodeAt: newest },
          });
          if (created > 0) outcome.updated++;
        } catch (err) {
          this.logger.error(`Reading podcast ${show.id} failed`, err);
          outcome.failed++;
        }
      }
    }

    if (outcome.checked === 0 && lastError) throw lastError;
    return outcome;
  }

  /**
   * A show the grouped call says nothing of is read on its own, once a day:
   * its news would else wait for the weekly refresh.
   */
  private async refreshUnanswered(item: PodcastItem): Promise<void> {
    const failedToday =
      item.syncFailedAt !== null && isCatalogFresh(item.syncFailedAt);
    if (isCatalogFresh(item.lastSyncedAt) || failedToday) return;
    await this.refreshOrKeep(item);
  }

  /** Throws when the provider fails: an outage must not read as "no result". */
  async search(query: string): Promise<PodcastSummaryResponseDto[]> {
    const key = searchKey(query);
    const cached = this.searches.get(key);
    if (cached) return cached;

    const results = (await this.podcastIndex.search(query)).map(
      withServedCover,
    );
    this.searches.set(key, results);
    return results;
  }

  /**
   * A page of the shows trending in a language, for the starter deck. Each
   * takes a call of its own, hence pages kept a day for everyone; one that
   * fails is left out, unless they all do.
   */
  trending(
    lang: string,
    page: number,
    pageSize: number,
  ): Promise<PodcastSummaryResponseDto[]> {
    return this.trendingPages.getOrLoad(
      `${lang}:${page}:${pageSize}`,
      async () => {
        const ranking = await this.rankings.getOrLoad(lang, () =>
          this.podcastIndex.trendingFeedIds(lang, MAX_TRENDING),
        );
        const shows = await Promise.allSettled(
          ranking
            .slice(page * pageSize, (page + 1) * pageSize)
            .map((feedId) => this.podcastIndex.getShowOfFeed(feedId)),
        );
        const failed = shows.find((show) => show.status === "rejected");

        if (failed && shows.every((show) => show.status === "rejected")) {
          throw failed.reason;
        }

        return shows.flatMap((show) =>
          show.status === "fulfilled" && show.value
            ? [withServedCover(show.value)]
            : [],
        );
      },
    );
  }

  /** Live details, or from memory: nothing is persisted. */
  private async liveDetails(sourceId: string): Promise<ProviderPodcastDetails> {
    const cached = this.details.get(sourceId);
    if (cached) return cached;

    const details = await this.podcastIndex.getDetails(sourceId);
    this.details.set(sourceId, details);
    return details;
  }

  /**
   * The show's page: the stored copy when there is one, which the refresh job
   * or {@link withEpisodes} keeps current, else the live one, persisting
   * nothing — a previewed show must not enter the on-demand cache.
   */
  async getDetails(
    source: PodcastSource,
    sourceId: string,
  ): Promise<{ podcastItemId: string | null; details: PodcastDetails }> {
    const ref = await this.prisma.podcastExternalId.findUnique({
      where: { source_externalId: { source, externalId: sourceId } },
      include: { podcastItem: true },
    });

    if (ref) {
      const item = ref.podcastItem;
      return {
        podcastItemId: item.id,
        details: {
          source,
          sourceId,
          title: item.title,
          author: item.author,
          coverUrl: podcastCoverUrl(item.coverUrl),
          overview: item.overview,
          genres: item.genres,
          language: item.language,
          siteUrl: item.siteUrl,
          latestEpisodeAt: item.latestEpisodeAt?.toISOString() ?? null,
        },
      };
    }

    const {
      summary,
      externalIds: _ids,
      serial: _serial,
      ...rest
    } = await this.liveDetails(sourceId);
    return {
      podcastItemId: null,
      details: { ...withServedCover(summary), ...rest },
    };
  }

  /**
   * On-demand cache entry point: called when a user starts referencing a
   * show. Fetches from the canonical source and persists it with its external
   * IDs. Throttled by lastSyncedAt (24h TTL).
   */
  async upsertFromSource(
    source: PodcastSource,
    sourceId: string,
  ): Promise<PodcastItem> {
    const existingRef = await this.prisma.podcastExternalId.findUnique({
      where: { source_externalId: { source, externalId: sourceId } },
      include: { podcastItem: true },
    });

    if (existingRef && isCatalogFresh(existingRef.podcastItem.lastSyncedAt)) {
      return existingRef.podcastItem;
    }

    if (existingRef) return this.refreshOrKeep(existingRef.podcastItem);
    return this.persistDetails(source, await this.liveDetails(sourceId));
  }

  /** Persist a show from details already fetched (create or refresh). */
  async persistDetails(
    source: PodcastSource,
    details: ProviderPodcastDetails,
  ): Promise<PodcastItem> {
    const canonicalId = details.externalIds.find(
      (ext) => ext.source === source,
    )?.externalId;

    if (!canonicalId) {
      throw new Error(`Provider details for ${source} carry no ${source} id`);
    }

    const where = {
      source_externalId: { source, externalId: canonicalId },
    };
    const existingRef = await this.prisma.podcastExternalId.findUnique({
      where,
    });

    if (existingRef) {
      return this.prisma.podcastItem.update({
        where: { id: existingRef.podcastItemId },
        data: baseFields(details),
      });
    }

    try {
      return await this.prisma.podcastItem.create({
        data: {
          ...baseFields(details),
          canonicalSource: source,
          externalIds: { create: details.externalIds },
        },
      });
    } catch (err) {
      // Two requests can reach here for the same uncached work: the loser
      // violates the external id's unique constraint and adopts the winner's
      // row, as MediaItemService does, rather than fail with a 500.
      if (!isUniqueViolation(err)) throw err;

      const winner = await this.prisma.podcastExternalId.findUnique({
        where,
        include: { podcastItem: true },
      });
      if (winner) return winner.podcastItem;
      throw err;
    }
  }

  /** The newest episodes of a show nobody tracks: nothing is persisted. */
  async previewEpisodes(sourceId: string): Promise<ProviderPodcastEpisode[]> {
    const cached = this.previews.get(sourceId);
    if (cached) return cached;

    const { episodes } = await this.podcastIndex.getEpisodes(sourceId, {
      max: PREVIEW_EPISODES,
    });
    this.previews.set(sourceId, episodes);
    return episodes;
  }

  /**
   * The show read again, or its stored copy when the source fails: an outage
   * mustn't block tracking or opening a work the cache already holds.
   */
  private async refreshOrKeep(item: PodcastItem): Promise<PodcastItem> {
    try {
      return await this.refresh(item.id, false);
    } catch (err) {
      this.logger.warn(
        `Podcast ${item.id} can't be read again, serving the cached copy`,
        err,
      );
      await this.prisma.podcastItem.update({
        where: { id: item.id },
        data: { syncFailedAt: new Date() },
      });
      return item;
    }
  }

  /**
   * The stored show with its episodes; null for one nobody ever tracked. They
   * are read from the source the first time, and again when the jobs left the
   * show alone since: they only follow those someone listens to.
   */
  async withEpisodes(
    source: PodcastSource,
    sourceId: string,
  ): Promise<PodcastItem | null> {
    const itemOf = () =>
      this.prisma.podcastItem.findFirst({
        where: { externalIds: { some: { source, externalId: sourceId } } },
        include: {
          _count: {
            select: { entries: { where: { status: { not: "DROPPED" } } } },
          },
        },
      });
    const item = await itemOf();
    if (!item) return null;

    if (!item.episodesSyncedAt) {
      await this.syncEpisodes(item, sourceId);
      return itemOf();
    }

    const failedLately =
      item.syncFailedAt &&
      item.syncFailedAt.getTime() > Date.now() - RETRY_AFTER_MS;
    const followed = item._count.entries > 0;
    return followed || isCatalogFresh(item.lastSyncedAt) || failedLately
      ? item
      : this.refreshOrKeep(item);
  }

  /** Re-sync from the canonical source, bypassing the TTL (admin). */
  forceRefresh(podcastItemId: string): Promise<PodcastItem> {
    return this.refresh(podcastItemId, true);
  }

  private async refresh(
    podcastItemId: string,
    allEpisodes: boolean,
  ): Promise<PodcastItem> {
    const item = await this.prisma.podcastItem.findUniqueOrThrow({
      where: { id: podcastItemId },
      include: { externalIds: true },
    });
    const sourceId = canonicalExternalId(item, item.externalIds);

    if (!sourceId) {
      throw new Error(
        `Podcast ${podcastItemId} has no ${item.canonicalSource} id`,
      );
    }

    const details = await this.podcastIndex.getDetails(sourceId);
    await this.syncEpisodes(item, sourceId, allEpisodes);
    // Last: it marks the show as fresh, episodes included.
    return this.persistDetails(item.canonicalSource as PodcastSource, details);
  }

  /**
   * Brings a stored show's episodes in: every one the source gives when
   * `all`, or when that was last done a week ago, else the recent ones. A
   * full read also drops what the source withdrew, unless someone listened to
   * it or starred it (docs/adr/0003-data-model.md). Resolves to how many are new.
   */
  async syncEpisodes(
    item: Pick<PodcastItem, "id" | "episodesSyncedAt">,
    sourceId: string,
    all = false,
  ): Promise<number> {
    const now = Date.now();
    const full =
      all ||
      !item.episodesSyncedAt ||
      item.episodesSyncedAt.getTime() < now - EPISODES_FULL_SYNC_MS;
    const { episodes, complete } = await this.podcastIndex.getEpisodes(
      sourceId,
      full ? {} : { since: new Date(now - EPISODES_RECENT_MS) },
    );
    const created = await this.persistEpisodes(item.id, episodes);
    if (!full) return created;

    const oldest = episodes.at(-1)?.publishedAt;

    // Past the source's limit, a missing episode is only out of its reach.
    if (oldest) {
      await this.prisma.podcastEpisode.deleteMany({
        where: {
          podcastItemId: item.id,
          guid: { notIn: episodes.map((episode) => episode.guid) },
          publishedAt: complete ? undefined : { gt: oldest },
          listens: { none: {} },
          favorites: { none: {} },
        },
      });
    }

    await this.prisma.podcastItem.update({
      where: { id: item.id },
      data: { episodesSyncedAt: new Date(now), hasOlderEpisodes: !complete },
    });
    return created;
  }

  /** Creates the new episodes and updates the ones that changed, no other. */
  private async persistEpisodes(
    podcastItemId: string,
    episodes: ProviderPodcastEpisode[],
  ): Promise<number> {
    const stored = new Map(
      (
        await this.prisma.podcastEpisode.findMany({
          where: {
            podcastItemId,
            guid: { in: episodes.map((episode) => episode.guid) },
          },
        })
      ).map((episode) => [episode.guid, episode]),
    );

    const { count } = await this.prisma.podcastEpisode.createMany({
      data: episodes
        .filter((episode) => !stored.has(episode.guid))
        .map((episode) => ({ podcastItemId, ...episode })),
      // Two syncs of one show can cross.
      skipDuplicates: true,
    });

    for (const episode of episodes) {
      const before = stored.get(episode.guid);
      if (!before || !hasChanged(before, episode)) continue;
      await this.prisma.podcastEpisode.update({
        where: { id: before.id },
        data: episode,
      });
    }

    return count;
  }
}

/**
 * An episode out since the newest one stored. One dated ahead isn't out yet,
 * and one past the reach of a recent read waits for the weekly full one.
 */
function hasNews(
  show: Pick<PodcastItem, "episodesSyncedAt">,
  newest: Date,
  stored: Date | undefined,
): boolean {
  const now = Date.now();
  if (newest.getTime() > now) return false;
  if (!show.episodesSyncedAt) return true;
  return (
    newest.getTime() > now - EPISODES_RECENT_MS && (!stored || newest > stored)
  );
}

/** What the app shows of a show, its cover from here rather than from its feed. */
const withServedCover = (
  summary: PodcastSummaryResponseDto,
): PodcastSummaryResponseDto => ({
  ...summary,
  coverUrl: podcastCoverUrl(summary.coverUrl),
});

const hasChanged = (before: PodcastEpisode, after: ProviderPodcastEpisode) =>
  before.title !== after.title ||
  before.type !== after.type ||
  before.publishedAt.getTime() !== after.publishedAt.getTime() ||
  before.durationSec !== after.durationSec ||
  before.season !== after.season ||
  before.number !== after.number ||
  before.overview !== after.overview ||
  before.url !== after.url;

function baseFields(details: ProviderPodcastDetails) {
  return {
    title: details.summary.title,
    author: details.summary.author,
    coverUrl: details.summary.coverUrl,
    overview: details.overview,
    genres: details.genres,
    language: details.language,
    siteUrl: details.siteUrl,
    latestEpisodeAt: details.latestEpisodeAt
      ? new Date(details.latestEpisodeAt)
      : null,
    serial: details.serial,
    lastSyncedAt: new Date(),
    syncFailedAt: null,
  };
}
