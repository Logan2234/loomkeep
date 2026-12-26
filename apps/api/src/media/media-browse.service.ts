import {
  MEDIA_FILTER_STATUSES,
  MEDIA_SORT_KEYS,
  MEDIA_SYNTHETIC_STATUS,
  type MediaSortKey,
  type PagedResult,
} from "@loomkeep/shared/contracts";
import { EntryStatus, MediaType, WorkTargetType } from "@loomkeep/shared/enums";
import {
  episodesTimeLeft,
  isDormant,
  isGhost,
  isRuntimeKnown,
  runtimeFor,
} from "@loomkeep/shared/rules";
import { Injectable } from "@nestjs/common";
import type { Prisma } from "@prisma/client";
import { canonicalExternalId } from "../common/external-id.util";
import { parseEnumList } from "../common/parse-enum-param.util";
import { PrismaService } from "../prisma/prisma.service";
import { RatingService } from "../reviews/rating.service";
import { splitBatch } from "../work/bulk-entries.util";
import type { BulkEntriesTargetBody } from "../work/dto/bulk-entries.dto";
import type { EntryStatusCountResponseDto } from "../work/dto/entry-status-count.dto";
import type { PileSummaryResponseDto } from "../work/dto/pile-summary-response.dto";
import {
  assertEntryOwnership,
  listEntryPage,
  RECENTLY_UPDATED_FIRST,
  searchTerm,
} from "../work/entry-lifecycle.util";
import { possessionWhere } from "../work/entry-loan.util";
import { summarizePile } from "../work/pile.util";
import { airedWhere } from "./airing-status.util";
import type { LibraryEntryResponseDto } from "./dto/library-entry-response.dto";
import type { TrackedMediaResponseDto } from "./dto/tracked-media-response.dto";
import {
  compareMediaEntries,
  ENTRY_INCLUDE,
  ListEntriesFilters,
  materializedProgress,
  MEDIA_ROW_SELECT,
  MediaRow,
  type PileTitle,
} from "./media-entries.util";
import { toEntryDto } from "./media-entry.mapper";
import { MediaProgressService } from "./media-progress.service";
import { MediaTranslationService } from "./media-translation.service";
import { deriveStatus, normalizeAiringFinished } from "./status.util";
import { offeredBy } from "./streaming-offers.util";

/**
 * Reads a user's media library: the list, its header's pile, its status counts and
 * what a bulk action on its filters covers. MediaLibraryService writes to it.
 */
@Injectable()
export class MediaBrowseService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly translations: MediaTranslationService,
    private readonly ratings: RatingService,
    private readonly progress: MediaProgressService,
  ) {}

  /**
   * Media can't let Postgres pick the page: the status is derived from watch
   * progress, the default sort is the last viewing, and the search matches
   * the translated title. Every entry is ranked on a light row instead, from
   * the progress materialized on it — only the page gets the full progress
   * (next episode included) and the full DTO.
   */
  async listEntries(
    userId: string,
    filters: ListEntriesFilters,
  ): Promise<PagedResult<LibraryEntryResponseDto>> {
    const { rows, keep } = this.filteredRows(
      userId,
      filters,
      await this.servicesWhere(userId, filters),
    );

    return listEntryPage(filters, {
      sortKeys: MEDIA_SORT_KEYS,
      defaultSort: "recent",
      compare: compareMediaEntries,
      rows,
      keep,
      load: async (ids) => {
        const entries = await this.prisma.mediaEntry.findMany({
          where: { id: { in: ids } },
          include: ENTRY_INCLUDE,
        });
        const mediaItemIds = entries.map((e) => e.mediaItemId);
        const [ratings, progressByMedia, titles] = await Promise.all([
          this.ratings.getRatings(userId, WorkTargetType.MEDIA, mediaItemIds),
          this.progress.computeProgressBatch(
            userId,
            mediaItemIds,
            new Map(
              entries.flatMap((e) =>
                e.rewatchStartedAt ? [[e.mediaItemId, e.rewatchStartedAt]] : [],
              ),
            ),
          ),
          this.titlesIn(mediaItemIds, filters.lang),
        ]);
        await this.progress.describeNextEpisodes(progressByMedia, filters.lang);
        return entries.map((entry) => {
          const p = progressByMedia.get(entry.mediaItemId);
          return toEntryDto(
            entry,
            p?.progress ?? null,
            p?.lastWatchedAt ?? null,
            ratings.get(entry.mediaItemId) ?? null,
            titles.get(entry.mediaItemId),
          );
        });
      },
    });
  }

  /**
   * What's left to watch among the entries the library list would show under
   * the same filters (UX-02): planned titles in full, plus the aired,
   * unwatched episodes of what's in progress. Specials (season 0) never
   * count, as for progress. A title with no known length falls back to the
   * per-type default, flagged as an estimate — same rule as the stats.
   */
  async getPile(
    userId: string,
    filters: ListEntriesFilters,
  ): Promise<PileSummaryResponseDto> {
    return summarizePile(
      "MINUTES",
      await this.pileItems(
        userId,
        filters,
        await this.servicesWhere(userId, filters),
      ),
    );
  }

  /**
   * How many entries each status pill stands for under the list's other
   * filters. A dormant show counts as in progress too, as it filters.
   */
  async countStatuses(
    userId: string,
    filters: ListEntriesFilters,
  ): Promise<EntryStatusCountResponseDto[]> {
    const { rows, found, matches } = this.filteredRows(
      userId,
      filters,
      await this.servicesWhere(userId, filters),
    );
    const shown = (await rows("recent")).filter(found);
    return MEDIA_FILTER_STATUSES.map((status) => ({
      status,
      count: shown.filter((row) => matches(row, status)).length,
    }));
  }

  /**
   * Each title of the whole pile, with the minutes left on it: what the
   * subscriptions bilan splits by service. Same rules as `getPile`.
   */
  pileTitles(userId: string): Promise<PileTitle[]> {
    return this.pileItems(userId, {}, undefined);
  }

  private async pileItems(
    userId: string,
    filters: ListEntriesFilters,
    offered: Prisma.MediaItemWhereInput | undefined,
  ): Promise<PileTitle[]> {
    const { rows, keep } = this.filteredRows(userId, filters, offered);
    const pileIds = (await rows("recent"))
      .filter(
        (row) =>
          keep(row) &&
          (row.status === EntryStatus.PLANNED ||
            row.status === EntryStatus.WATCHING),
      )
      .map((row) => row.id);
    const entries = await this.prisma.mediaEntry.findMany({
      where: { id: { in: pileIds } },
      select: {
        mediaItemId: true,
        mediaItem: { select: { type: true, runtimeMin: true } },
      },
    });
    const now = new Date();
    const episodes = await this.prisma.episode.findMany({
      where: {
        season: {
          number: { not: 0 },
          mediaItemId: {
            in: entries
              .filter((e) => e.mediaItem.type !== MediaType.MOVIE)
              .map((e) => e.mediaItemId),
          },
        },
        ...airedWhere(now),
        watches: { none: { userId } },
      },
      select: { runtimeMin: true, season: { select: { mediaItemId: true } } },
    });
    const episodesByMedia = new Map<string, typeof episodes>();

    for (const episode of episodes) {
      const id = episode.season.mediaItemId;
      const group = episodesByMedia.get(id);
      if (group) group.push(episode);
      else episodesByMedia.set(id, [episode]);
    }

    return entries.map(({ mediaItemId, mediaItem }) => {
      if (mediaItem.type === MediaType.MOVIE) {
        return {
          mediaItemId,
          amount: runtimeFor(mediaItem.type, mediaItem.runtimeMin),
          estimated: !isRuntimeKnown(null, mediaItem.runtimeMin),
        };
      }

      const left = episodesByMedia.get(mediaItemId) ?? [];
      const remaining = episodesTimeLeft(
        mediaItem.type,
        mediaItem.runtimeMin,
        left,
      );
      return {
        mediaItemId,
        amount: remaining.minutes,
        estimated: remaining.estimated,
      };
    });
  }

  /** "On my services": the titles one of the user's services includes. */
  private async servicesWhere(
    userId: string,
    filters: ListEntriesFilters,
  ): Promise<Prisma.MediaItemWhereInput | undefined> {
    if (!filters.onMyServices) return undefined;
    return offeredBy(
      await this.progress.myServices(userId, filters.acceptLanguage),
    );
  }

  /**
   * The user's own picks, or one batch of the entries the list shows under
   * the filters (see BULK_FILTER_BATCH), by id after `after`.
   */
  async bulkTargetIds(
    userId: string,
    target: BulkEntriesTargetBody,
    acceptLanguage: string | undefined,
  ): Promise<{ ids: string[]; next: string | null }> {
    if (!target.filters) {
      const owned = await this.prisma.mediaEntry.findMany({
        where: { userId, id: { in: target.ids ?? [] } },
        select: { id: true },
      });
      return { ids: owned.map((e) => e.id), next: null };
    }

    const filters = { ...target.filters, acceptLanguage };
    const { rows, keep } = this.filteredRows(
      userId,
      filters,
      await this.servicesWhere(userId, filters),
    );
    const after = target.after;
    const matching = (await rows("recent"))
      .filter(keep)
      .filter((row) => after === undefined || row.id > after)
      .sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
    const { batch, next } = splitBatch(matching, target);
    return { ids: batch.map((row) => row.id), next };
  }

  /**
   * Media can't let Postgres filter everything: the status is derived from
   * watch progress and the search matches the translated title. Every entry
   * is read as a light row, its progress counted in SQL, then `keep` applies
   * what SQL couldn't — shared by the list and the pile so the header's
   * figure always covers exactly what the list shows.
   */
  private filteredRows(
    userId: string,
    filters: ListEntriesFilters,
    offered: Prisma.MediaItemWhereInput | undefined,
  ) {
    const q = searchTerm(filters)?.toLowerCase();
    const byType =
      filters.types && filters.types.length > 0
        ? { type: { in: filters.types } }
        : undefined;
    const where: Prisma.MediaEntryWhereInput = {
      userId,
      favorite: filters.favorite ? true : undefined,
      ...possessionWhere(filters),
      mediaItem: byType || offered ? { ...byType, ...offered } : undefined,
    };
    const statuses = parseEnumList(
      filters.statuses ?? [],
      MEDIA_FILTER_STATUSES,
      "status",
    );

    const rows = async (sort: MediaSortKey): Promise<MediaRow[]> => {
      const entries = await this.prisma.mediaEntry.findMany({
        where,
        orderBy: RECENTLY_UPDATED_FIRST,
        select: MEDIA_ROW_SELECT,
      });
      const ids = entries.map((e) => e.mediaItemId);
      const [ratings, titles] = await Promise.all([
        sort === "rating"
          ? this.ratings.getRatings(userId, WorkTargetType.MEDIA, ids)
          : new Map<string, number>(),
        q || sort === "title"
          ? this.titlesIn(ids, filters.lang)
          : new Map<string, string>(),
      ]);

      return entries.map((entry) => {
        const progress = materializedProgress(entry);
        // Same fallback as toEntryDto: a movie has no episode watches.
        const lastWatchedAt = entry.lastWatchedAt ?? entry.finishedAt;
        return {
          id: entry.id,
          status: deriveStatus(
            entry.mediaItem.type,
            progress,
            normalizeAiringFinished(entry.mediaItem.status),
            entry.status,
            !!entry.rewatchStartedAt,
          ),
          rating: ratings.get(entry.mediaItemId) ?? null,
          startedAt: entry.startedAt?.toISOString() ?? null,
          finishedAt: entry.finishedAt?.toISOString() ?? null,
          createdAt: entry.createdAt.toISOString(),
          lastWatchedAt: lastWatchedAt?.toISOString() ?? null,
          mediaItem: {
            title: titles.get(entry.mediaItemId) ?? entry.mediaItem.title,
            releaseDate: entry.mediaItem.releaseDate?.toISOString() ?? null,
          },
          progress,
        };
      });
    };

    // "DORMANT" and "GHOST" are synthetic refinements of WATCHING.
    const matches = (row: MediaRow, s: string) =>
      s === MEDIA_SYNTHETIC_STATUS.DORMANT
        ? isDormant(row)
        : s === MEDIA_SYNTHETIC_STATUS.GHOST
          ? isGhost(row)
          : row.status === s;
    const found = (row: MediaRow) =>
      !q || row.mediaItem.title.toLowerCase().includes(q);
    const keep = (row: MediaRow) =>
      (statuses.length === 0 || statuses.some((s) => matches(row, s))) &&
      found(row);

    return { rows, keep, found, matches };
  }

  private titlesIn(
    mediaItemIds: string[],
    lang: string | undefined,
  ): Promise<Map<string, string>> {
    return lang
      ? this.translations.translatedTitles(mediaItemIds, lang)
      : Promise.resolve(new Map<string, string>());
  }

  async getEntry(
    userId: string,
    entryId: string,
  ): Promise<LibraryEntryResponseDto> {
    const entry = await assertEntryOwnership(userId, () =>
      this.prisma.mediaEntry.findUnique({
        where: { id: entryId },
        include: ENTRY_INCLUDE,
      }),
    );
    return this.progress.entryDto(
      userId,
      entry,
      await this.ratings.getRating(
        userId,
        WorkTargetType.MEDIA,
        entry.mediaItemId,
      ),
    );
  }

  /**
   * Every work the user tracks, with its effective status — the same
   * derivation as the library list, from the materialized progress of each
   * entry. See MediaLibraryController.listTracked.
   */
  async trackedStatuses(userId: string): Promise<TrackedMediaResponseDto[]> {
    const entries = await this.prisma.mediaEntry.findMany({
      where: { userId },
      select: {
        status: true,
        watchedEpisodes: true,
        rewatchStartedAt: true,
        mediaItem: {
          select: {
            type: true,
            status: true,
            episodeCount: true,
            canonicalSource: true,
            externalIds: { select: { source: true, externalId: true } },
          },
        },
      },
    });

    return entries.flatMap((entry) => {
      const { mediaItem } = entry;
      const sourceId = canonicalExternalId(mediaItem, mediaItem.externalIds);
      if (!sourceId) return [];
      return [
        {
          type: mediaItem.type as MediaType,
          sourceId,
          status: deriveStatus(
            mediaItem.type,
            materializedProgress(entry),
            normalizeAiringFinished(mediaItem.status),
            entry.status,
            !!entry.rewatchStartedAt,
          ),
        },
      ];
    });
  }
}
