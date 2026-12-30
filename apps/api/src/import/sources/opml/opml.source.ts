import { Domain, PodcastSource, PodcastStatus } from "@loomkeep/shared/enums";
import { Injectable, Logger } from "@nestjs/common";
import type { PodcastSummaryResponseDto } from "../../../podcasts/dto/podcast-summary-response.dto";
import { podcastCoverUrl } from "../../../podcasts/podcast-cover.util";
import { PodcastEntryImportWriter } from "../../../podcasts/podcast-entry-import.writer";
import { PodcastItemService } from "../../../podcasts/podcast-item.service";
import { PodcastIndexProvider } from "../../../podcasts/providers/podcast-index.provider";
import type { ProviderPodcastFeeds } from "../../../podcasts/providers/podcast-provider.types";
import { PrismaService } from "../../../prisma/prisma.service";
import type { ImportPlanItemResponseDto } from "../../dto/import-plan-item-response.dto";
import type { ImportPlanResponseDto } from "../../dto/import-plan-response.dto";
import type { ImportReportResponseDto } from "../../dto/import-report-response.dto";
import type { ImportReportTileResponseDto } from "../../dto/import-report-tile-response.dto";
import {
  type CommitDecisions,
  type ImportReq,
  indexPlanMatches,
  pickStatus,
  type ProgressReporter,
} from "../../import-source";
import { feedAddress, type OpmlFeed, parseOpml } from "./opml.parser";

/**
 * Podcast subscriptions, from the OPML file podcast apps export: the shows
 * alone, no listen. A feed's address can carry a private access code (a paid
 * show's), so none is sent to the catalogue: a show is looked up by its title
 * and its address compared here.
 */
@Injectable()
export class OpmlImportSource implements ImportReq<OpmlFeed[]> {
  readonly id = "opml";
  readonly searchDomain = Domain.PODCASTS;
  readonly supportsOverwrite = false;
  readonly requiredEnvKeys = [
    "PODCASTINDEX_API_KEY",
    "PODCASTINDEX_API_SECRET",
  ];

  private readonly logger = new Logger(OpmlImportSource.name);
  private readonly writer: PodcastEntryImportWriter;

  constructor(
    private readonly prisma: PrismaService,
    private readonly podcastIndex: PodcastIndexProvider,
    private readonly podcastItems: PodcastItemService,
  ) {
    this.writer = new PodcastEntryImportWriter(prisma);
  }

  parseInput(input: string): OpmlFeed[] {
    return parseOpml(input);
  }

  async buildPlan(
    userId: string,
    feeds: OpmlFeed[],
    progress: ProgressReporter,
  ): Promise<ImportPlanResponseDto> {
    progress.setTotal(feeds.length);
    const resolved: {
      feed: OpmlFeed;
      show: PodcastSummaryResponseDto | null;
      apiError: boolean;
    }[] = [];

    for (const feed of feeds) {
      try {
        resolved.push({ feed, show: await this.find(feed), apiError: false });
      } catch (err) {
        this.logger.warn(
          `Podcast Index search failed for "${feed.title}"`,
          err,
        );
        resolved.push({ feed, show: null, apiError: true });
      }

      progress.tick();
    }

    const tracked = await this.trackedShows(
      userId,
      resolved.flatMap(({ show }) => (show ? [show.sourceId] : [])),
    );
    const items = resolved.map(({ feed, show, apiError }, index) =>
      toItem(`feed-${index}`, feed, show, {
        apiError,
        alreadyInLibrary: show !== null && tracked.has(show.sourceId),
      }),
    );
    const matched = items.filter((item) => item.match).length;
    const apiErrors = resolved.filter((r) => r.apiError).length;

    return {
      groups: [{ id: "podcasts", items }],
      counts: {
        total: items.length,
        matched,
        unresolved: items.length - matched - apiErrors,
        apiErrors,
      },
      searchDomain: Domain.PODCASTS,
    };
  }

  async commit(
    userId: string,
    _feeds: OpmlFeed[],
    plan: ImportPlanResponseDto,
    decisions: CommitDecisions,
    progress: ProgressReporter,
  ): Promise<ImportReportResponseDto> {
    const matchByKey = indexPlanMatches(plan);
    progress.setTotal(decisions.include.size);
    // Two feeds can be one show (a public one and a paid one).
    const written = new Set<string>();
    let failed = 0;

    for (const key of decisions.include) {
      const match = decisions.overrides.get(key) ?? matchByKey.get(key);
      progress.tick();
      if (!match) continue;

      try {
        const item = await this.podcastItems.upsertFromSource(
          match.source as PodcastSource,
          match.sourceId,
        );
        await this.writer.addShow(
          userId,
          item.id,
          pickStatus(
            PodcastStatus,
            PodcastStatus.LISTENING,
            decisions.statuses.get(key),
          ),
        );
        written.add(item.id);
      } catch (err) {
        this.logger.warn(`OPML import of ${match.sourceId} failed`, err);
        failed++;
      }
    }

    const tiles: ImportReportTileResponseDto[] = [
      { id: "podcasts", value: written.size },
    ];
    if (failed > 0) tiles.push({ id: "failed", value: failed });
    return { overwrite: false, tiles };
  }

  /**
   * The show at this feed's address, else the only one with its exact title.
   * Several shows of one title are left for the user to tell apart.
   */
  private async find(
    feed: OpmlFeed,
  ): Promise<PodcastSummaryResponseDto | null> {
    const exact = await this.podcastIndex.searchByTitle(feed.title);
    const match =
      atAddress(exact, feed) ??
      onlyOne(exact.filter(({ summary }) => sameTitle(summary, feed)));
    if (match) return match.summary;

    const close = await this.podcastIndex.searchByTerm(feed.title);
    return atAddress(close, feed)?.summary ?? null;
  }

  /** Podcast Index ids (of the given ones) the user already has an entry for. */
  private async trackedShows(
    userId: string,
    sourceIds: string[],
  ): Promise<Set<string>> {
    const refs = await this.prisma.podcastExternalId.findMany({
      where: {
        source: PodcastSource.PODCAST_INDEX,
        externalId: { in: sourceIds },
        podcastItem: { entries: { some: { userId } } },
      },
      select: { externalId: true },
    });
    return new Set(refs.map((ref) => ref.externalId));
  }
}

const atAddress = (shows: ProviderPodcastFeeds[], feed: OpmlFeed) => {
  const address = feedAddress(feed.url);
  return shows.find((show) =>
    show.feedUrls.some((url) => feedAddress(url) === address),
  );
};

const sameTitle = (show: PodcastSummaryResponseDto, feed: OpmlFeed) =>
  show.title.toLowerCase() === feed.title.toLowerCase();

const onlyOne = <T>(values: T[]): T | undefined =>
  values.length === 1 ? values[0] : undefined;

function toItem(
  key: string,
  feed: OpmlFeed,
  show: PodcastSummaryResponseDto | null,
  flags: { alreadyInLibrary: boolean; apiError: boolean },
): ImportPlanItemResponseDto {
  const coverUrl = podcastCoverUrl(show?.coverUrl ?? null);
  return {
    key,
    title: show?.title ?? feed.title,
    sourceTitle: feed.title,
    context: { kind: "podcast", author: show?.author ?? null },
    coverUrl,
    match: show && {
      source: show.source,
      sourceId: show.sourceId,
      title: show.title,
      year: null,
      coverUrl,
    },
    include: show !== null && !flags.alreadyInLibrary,
    alreadyInLibrary: flags.alreadyInLibrary,
    defaultStatus: PodcastStatus.LISTENING,
    ...(flags.apiError && { apiError: true }),
  };
}
