import {
  GAME_SORT_KEYS,
  type PagedResult,
  SESSION_FILTER_PAUSED,
} from "@loomkeep/shared/contracts";
import { GameStatus, WorkTargetType } from "@loomkeep/shared/enums";
import { Injectable } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import { RatingService } from "../reviews/rating.service";
import type { EntryStatusCountResponseDto } from "../work/dto/entry-status-count.dto";
import type { PileSummaryResponseDto } from "../work/dto/pile-summary-response.dto";
import {
  assertEntryOwnership,
  listEntryPage,
  pausedStatusClause,
  RECENTLY_UPDATED_FIRST,
} from "../work/entry-lifecycle.util";
import {
  GAME_PILE_STATUSES,
  gamePileItem,
  summarizePile,
} from "../work/pile.util";
import type { GameEntryResponseDto } from "./dto/game-entry-response.dto";
import {
  compareGameEntries,
  GAME_ROW_SELECT,
  GAME_SQL_SORTS,
  gameEntryWhere,
  type GameListFilters,
} from "./game-browse.util";
import { ENTRY_INCLUDE, toEntryDto } from "./game-entry.mapper";

/**
 * Reads a user's game library: the list, its header's pile and its status counts.
 * GameLibraryService writes to it.
 */
@Injectable()
export class GameBrowseService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly ratings: RatingService,
  ) {}

  async listEntries(
    userId: string,
    filters: GameListFilters,
  ): Promise<PagedResult<GameEntryResponseDto>> {
    const where = gameEntryWhere(userId, filters);
    const ratingsOf = (gameItemIds: string[]) =>
      this.ratings.getRatings(userId, WorkTargetType.GAME, gameItemIds);

    return listEntryPage(filters, {
      sortKeys: GAME_SORT_KEYS,
      defaultSort: "added",
      compare: compareGameEntries,
      sqlSorts: GAME_SQL_SORTS,
      sqlPage: async (orderBy, skip, take) => {
        const [page, total] = await Promise.all([
          this.prisma.gameEntry.findMany({
            where,
            orderBy: [...orderBy, ...RECENTLY_UPDATED_FIRST],
            skip,
            take,
            select: { id: true },
          }),
          this.prisma.gameEntry.count({ where }),
        ]);
        return { ids: page.map((e) => e.id), total };
      },
      rows: async (sort) => {
        const rows = await this.prisma.gameEntry.findMany({
          where,
          orderBy: RECENTLY_UPDATED_FIRST,
          select: GAME_ROW_SELECT,
        });
        const ratings =
          sort === "rating"
            ? await ratingsOf(rows.map((r) => r.gameItemId))
            : new Map<string, number>();
        return rows.map((r) => ({
          id: r.id,
          status: r.status,
          rating: ratings.get(r.gameItemId) ?? null,
          playtimeMinutes: r.playtimeMinutes,
          startedAt: r.startedAt?.toISOString() ?? null,
          finishedAt: r.finishedAt?.toISOString() ?? null,
          createdAt: r.createdAt.toISOString(),
          game: {
            title: r.gameItem.title,
            releaseDate: r.gameItem.releaseDate?.toISOString() ?? null,
          },
        }));
      },
      load: async (ids) => {
        const entries = await this.prisma.gameEntry.findMany({
          where: { id: { in: ids } },
          include: ENTRY_INCLUDE,
        });
        const ratings = await ratingsOf(entries.map((e) => e.gameItemId));
        return entries.map((e) =>
          toEntryDto(e, ratings.get(e.gameItemId) ?? null),
        );
      },
    });
  }

  /**
   * What's left to play among the entries the list would show under the same
   * filters (UX-02), from IGDB's "normal" playthrough average. A game IGDB
   * has no average for is left out of the total, and `counted` says so.
   */
  async getPile(
    userId: string,
    filters: GameListFilters,
  ): Promise<PileSummaryResponseDto> {
    const entries = await this.prisma.gameEntry.findMany({
      where: {
        AND: [
          gameEntryWhere(userId, filters),
          { status: { in: [...GAME_PILE_STATUSES] } },
        ],
      },
      select: {
        status: true,
        playtimeMinutes: true,
        gameItem: { select: { timeToBeatNormallyMin: true } },
      },
    });
    return summarizePile(
      "MINUTES",
      entries.map((e) =>
        gamePileItem(
          e.status,
          e.gameItem.timeToBeatNormallyMin,
          e.playtimeMinutes,
        ),
      ),
    );
  }

  /**
   * How many entries each status pill stands for under the list's other
   * filters. A paused one counts as in progress too, as it filters.
   */
  async countStatuses(
    userId: string,
    filters: GameListFilters,
  ): Promise<EntryStatusCountResponseDto[]> {
    const where = gameEntryWhere(userId, { ...filters, statuses: [] });
    const [byStatus, paused] = await Promise.all([
      this.prisma.gameEntry.groupBy({ by: ["status"], where, _count: true }),
      this.prisma.gameEntry.count({
        where: {
          AND: [where, pausedStatusClause(GameStatus.PLAYING, new Date())],
        },
      }),
    ]);
    return [
      ...byStatus.map((row) => ({ status: row.status, count: row._count })),
      { status: SESSION_FILTER_PAUSED, count: paused },
    ];
  }

  /** The platforms the user plays on, for the library's platform filter. */
  async listPlatforms(userId: string): Promise<string[]> {
    const rows = await this.prisma.gameEntry.findMany({
      where: { userId, platform: { not: null } },
      distinct: ["platform"],
      select: { platform: true },
    });
    return rows
      .flatMap((r) => (r.platform ? [r.platform] : []))
      .sort((a, b) => a.localeCompare(b));
  }

  async getEntry(
    userId: string,
    entryId: string,
  ): Promise<GameEntryResponseDto> {
    const entry = await assertEntryOwnership(userId, () =>
      this.prisma.gameEntry.findUnique({
        where: { id: entryId },
        include: ENTRY_INCLUDE,
      }),
    );
    return toEntryDto(
      entry,
      await this.ratings.getRating(
        userId,
        WorkTargetType.GAME,
        entry.gameItemId,
      ),
    );
  }
}
