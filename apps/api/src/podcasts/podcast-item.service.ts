import { Domain, type PodcastSource } from "@loomkeep/shared/enums";
import { Injectable, Logger } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { Cron, CronExpression } from "@nestjs/schedule";
import type { PodcastItem } from "@prisma/client";
import {
  assertSomeRefreshed,
  CATALOG_SYNC_TTL_MS,
  isCatalogFresh,
  notFailedSince,
  type RefreshOutcome,
  summarizeRefresh,
} from "../common/catalog-sync.util";
import { DAY_MS } from "../common/date.util";
import { ExpiringCache } from "../common/expiring-cache.util";
import { isUniqueViolation } from "../common/prisma-error.util";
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
import { PodcastIndexProvider } from "./providers/podcast-index.provider";
import type { ProviderPodcastDetails } from "./providers/podcast-provider.types";

// Podcast Index publishes no rate limit and asks for a sound cache: one show
// at a time, 200 a run, four runs a day.
const MAX_REFRESHED_PER_RUN = 200;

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

  constructor(
    private readonly prisma: PrismaService,
    private readonly podcastIndex: PodcastIndexProvider,
    private readonly jobRuns: JobRunService,
    private readonly config: ConfigService,
  ) {}

  /** Every 6h: re-sync tracked shows whose cache is over a day old. */
  @Cron(CronExpression.EVERY_6_HOURS, { name: JOB_KEYS.PODCASTS_REFRESH_STALE })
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
    const staleBefore = new Date(Date.now() - CATALOG_SYNC_TTL_MS);
    const items = await this.prisma.podcastItem.findMany({
      where: {
        lastSyncedAt: { lt: staleBefore },
        AND: [notFailedSince(staleBefore)],
        entries: { some: { status: { not: "DROPPED" } } },
      },
      orderBy: { lastSyncedAt: "asc" },
      take: MAX_REFRESHED_PER_RUN,
      select: { id: true },
    });

    const failedIds: string[] = [];

    for (const item of items) {
      try {
        await this.forceRefresh(item.id);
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

  /** Throws when the provider fails: an outage must not read as "no result". */
  async search(query: string): Promise<PodcastSummaryResponseDto[]> {
    const key = query.trim().toLowerCase().replace(/\s+/g, " ");
    const cached = this.searches.get(key);
    if (cached) return cached;

    const results = await this.podcastIndex.search(query);
    this.searches.set(key, results);
    return results;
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
   * The show's page: the stored copy when someone tracks it, which the
   * refresh job keeps current, else the live one, persisting nothing — a
   * previewed show must not enter the on-demand cache.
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
          coverUrl: item.coverUrl,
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
      ...rest
    } = await this.liveDetails(sourceId);
    return { podcastItemId: null, details: { ...summary, ...rest } };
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

    let details: ProviderPodcastDetails;

    try {
      details = await this.liveDetails(sourceId);
    } catch (err) {
      // A provider outage mustn't block tracking a work the cache already
      // holds: the stale copy serves until the next refresh.
      if (!existingRef) throw err;
      this.logger.warn(
        `Podcast Index ${sourceId} unavailable, serving the cached copy`,
        err,
      );
      return existingRef.podcastItem;
    }

    return this.persistDetails(source, details);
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

  /** Re-sync from the canonical source, bypassing the TTL (admin, refresh job). */
  async forceRefresh(podcastItemId: string): Promise<PodcastItem> {
    const item = await this.prisma.podcastItem.findUniqueOrThrow({
      where: { id: podcastItemId },
      include: { externalIds: true },
    });
    const sourceId = item.externalIds.find(
      (ext) => ext.source === item.canonicalSource,
    )?.externalId;

    if (!sourceId) {
      throw new Error(
        `Podcast ${podcastItemId} has no ${item.canonicalSource} id`,
      );
    }

    return this.persistDetails(
      item.canonicalSource as PodcastSource,
      await this.podcastIndex.getDetails(sourceId),
    );
  }
}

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
    lastSyncedAt: new Date(),
    syncFailedAt: null,
  };
}
