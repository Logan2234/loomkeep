import { MUSIC_SORT_KEYS, type PagedResult } from "@loomkeep/shared/contracts";
import { WorkTargetType } from "@loomkeep/shared/enums";
import { Injectable } from "@nestjs/common";
import type { MusicStatus as DbMusicStatus } from "@prisma/client";
import { PrismaService } from "../prisma/prisma.service";
import { ReviewService } from "../reviews/review.service";
import type { EntryStatusCountResponseDto } from "../work/dto/entry-status-count.dto";
import type { PileSummaryResponseDto } from "../work/dto/pile-summary-response.dto";
import {
  assertEntryOwnership,
  listEntryPage,
  RECENTLY_UPDATED_FIRST,
} from "../work/entry-lifecycle.util";
import { MUSIC_PILE_STATUSES, summarizePile } from "../work/pile.util";
import type { MusicEntryResponseDto } from "./dto/music-entry-response.dto";
import {
  compareMusicEntries,
  MUSIC_ROW_SELECT,
  MUSIC_SQL_SORTS,
  musicEntryWhere,
  type MusicListFilters,
} from "./music-browse.util";
import { ENTRY_INCLUDE, toEntryDto } from "./music-entry.mapper";

/**
 * Reads a user's music library: the list, its header's pile and its status counts.
 * MusicLibraryService writes to it.
 */
@Injectable()
export class MusicBrowseService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly reviews: ReviewService,
  ) {}

  async listEntries(
    userId: string,
    filters: MusicListFilters,
  ): Promise<PagedResult<MusicEntryResponseDto>> {
    const where = musicEntryWhere(userId, filters);
    const ratingsOf = (musicItemIds: string[]) =>
      this.reviews.getRatings(userId, WorkTargetType.MUSIC, musicItemIds);

    return listEntryPage(filters, {
      sortKeys: MUSIC_SORT_KEYS,
      defaultSort: "added",
      compare: compareMusicEntries,
      sqlSorts: MUSIC_SQL_SORTS,
      sqlPage: async (orderBy, skip, take) => {
        const [page, total] = await Promise.all([
          this.prisma.musicEntry.findMany({
            where,
            orderBy: [...orderBy, ...RECENTLY_UPDATED_FIRST],
            skip,
            take,
            select: { id: true },
          }),
          this.prisma.musicEntry.count({ where }),
        ]);
        return { ids: page.map((e) => e.id), total };
      },
      rows: async (sort) => {
        const rows = await this.prisma.musicEntry.findMany({
          where,
          orderBy: RECENTLY_UPDATED_FIRST,
          select: MUSIC_ROW_SELECT,
        });
        const ratings =
          sort === "rating"
            ? await ratingsOf(rows.map((r) => r.musicItemId))
            : new Map<string, number>();
        return rows.map((r) => ({
          id: r.id,
          status: r.status,
          rating: ratings.get(r.musicItemId) ?? null,
          startedAt: r.startedAt?.toISOString() ?? null,
          finishedAt: r.finishedAt?.toISOString() ?? null,
          createdAt: r.createdAt.toISOString(),
          album: {
            title: r.musicItem.title,
            artists: r.musicItem.artists,
            releaseDate: r.musicItem.releaseDate?.toISOString() ?? null,
          },
        }));
      },
      load: async (ids) => {
        const entries = await this.prisma.musicEntry.findMany({
          where: { id: { in: ids } },
          include: ENTRY_INCLUDE,
        });
        const ratings = await ratingsOf(entries.map((e) => e.musicItemId));
        return entries.map((e) =>
          toEntryDto(e, ratings.get(e.musicItemId) ?? null),
        );
      },
    });
  }

  /**
   * What's left to listen to among the entries the list would show under the
   * same filters (UX-02). An album with no known length is left out of the
   * total, and `counted` says so.
   */
  async getPile(
    userId: string,
    filters: MusicListFilters,
  ): Promise<PileSummaryResponseDto> {
    const entries = await this.prisma.musicEntry.findMany({
      where: {
        AND: [
          musicEntryWhere(userId, filters),
          { status: { in: [...MUSIC_PILE_STATUSES] } },
        ],
      },
      select: { musicItem: { select: { runtimeMin: true } } },
    });
    return summarizePile(
      "MINUTES",
      entries.map((e) => ({
        amount: e.musicItem.runtimeMin,
        estimated: false,
      })),
    );
  }

  /**
   * How many entries each status pill stands for under the list's other
   * filters.
   */
  async countStatuses(
    userId: string,
    filters: MusicListFilters,
  ): Promise<EntryStatusCountResponseDto[]> {
    const where = musicEntryWhere(userId, { ...filters, statuses: [] });
    const byStatus = await this.prisma.musicEntry.groupBy({
      by: ["status"],
      where,
      _count: true,
    });
    return byStatus.map((row) => ({ status: row.status, count: row._count }));
  }

  /** The viewer's status for each MusicBrainz album they track (an artist's page). */
  async statusesBySourceId(
    userId: string,
    sourceIds: string[],
  ): Promise<Map<string, DbMusicStatus>> {
    if (sourceIds.length === 0) return new Map();
    const entries = await this.prisma.musicEntry.findMany({
      where: {
        userId,
        musicItem: {
          externalIds: {
            some: { source: "MUSICBRAINZ", externalId: { in: sourceIds } },
          },
        },
      },
      select: {
        status: true,
        musicItem: {
          select: {
            externalIds: {
              where: { source: "MUSICBRAINZ" },
              select: { externalId: true },
            },
          },
        },
      },
    });
    return new Map(
      entries.flatMap((entry) =>
        entry.musicItem.externalIds.map(
          (ext) => [ext.externalId, entry.status] as const,
        ),
      ),
    );
  }

  async getEntry(
    userId: string,
    entryId: string,
  ): Promise<MusicEntryResponseDto> {
    const entry = await assertEntryOwnership(userId, () =>
      this.prisma.musicEntry.findUnique({
        where: { id: entryId },
        include: ENTRY_INCLUDE,
      }),
    );
    return toEntryDto(
      entry,
      await this.reviews.getRating(
        userId,
        WorkTargetType.MUSIC,
        entry.musicItemId,
      ),
    );
  }
}
