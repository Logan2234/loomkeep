import {
  type GameSortKey,
  SESSION_FILTER_PAUSED,
} from "@loomkeep/shared/contracts";
import { GameStatus } from "@loomkeep/shared/enums";
import type { GameStatus as DbGameStatus, Prisma } from "@prisma/client";
import { parseEnumList } from "../common/parse-enum-param.util";
import { compareReleases, compareTitles, timeMs } from "../common/sort.util";
import type { ListEntriesFilters } from "../work/entry-lifecycle.util";
import {
  nullableDateSort,
  pausedStatusClause,
  searchTerm,
  titleContains,
} from "../work/entry-lifecycle.util";
import { possessionWhere } from "../work/entry-loan.util";
import type { GameEntryResponseDto } from "./dto/game-entry-response.dto";
import type { GameItemResponseDto } from "./dto/game-item-response.dto";

/** The shared list filters, plus the platforms played on. */
export interface GameListFilters extends ListEntriesFilters {
  platforms?: string[];
}

const GAME_STATUS_SORT_ORDER = [
  "BACKLOG",
  "PLAYING",
  "COMPLETED",
  "DROPPED",
] as const;

/** What ranking a game entry reads — a light slice of its DTO. */
type GameRow = Pick<
  GameEntryResponseDto,
  | "id"
  | "status"
  | "rating"
  | "playtimeMinutes"
  | "startedAt"
  | "finishedAt"
  | "createdAt"
> & {
  game: Pick<GameItemResponseDto, "title"> & { releaseDate: string | null };
};

export const GAME_ROW_SELECT = {
  id: true,
  gameItemId: true,
  status: true,
  playtimeMinutes: true,
  startedAt: true,
  finishedAt: true,
  createdAt: true,
  gameItem: { select: { title: true, releaseDate: true } },
} satisfies Prisma.GameEntrySelect;

// The sorts on a stored column, which Postgres pages itself. Unset dates go
// last in the natural (newest first) order, where `timeMs` ranks them.
export const GAME_SQL_SORTS: Partial<
  Record<
    GameSortKey,
    (asc: boolean) => Prisma.GameEntryOrderByWithRelationInput[]
  >
> = {
  added: (asc) => [{ createdAt: asc ? "asc" : "desc" }],
  playtime: (asc) => [{ playtimeMinutes: asc ? "asc" : "desc" }],
  finished: (asc) => [
    {
      finishedAt: nullableDateSort(asc),
    },
  ],
  started: (asc) => [
    {
      startedAt: nullableDateSort(asc),
    },
  ],
  released: (asc) => [
    {
      gameItem: {
        releaseDate: nullableDateSort(asc),
      },
    },
  ],
};

// Base comparator per criterion (its natural order); `order: "asc"` negates it.
export function compareGameEntries(
  sort: GameSortKey,
  a: GameRow,
  b: GameRow,
  locale: string | undefined,
): number {
  switch (sort) {
    case "title":
      return compareTitles(a.game.title, b.game.title, locale);
    case "rating":
      return (b.rating ?? -1) - (a.rating ?? -1);
    case "playtime":
      return b.playtimeMinutes - a.playtimeMinutes;
    case "finished":
      return timeMs(b.finishedAt) - timeMs(a.finishedAt);
    case "started":
      return timeMs(b.startedAt) - timeMs(a.startedAt);
    case "released":
      return compareReleases(a.game.releaseDate, b.game.releaseDate);
    case "status":
      return (
        GAME_STATUS_SORT_ORDER.indexOf(a.status) -
        GAME_STATUS_SORT_ORDER.indexOf(b.status)
      );
    case "added":
      return b.createdAt.localeCompare(a.createdAt);
  }
}

/** The entries the list shows under the filters: its page, its counts, its bulk actions. */
export function gameEntryWhere(
  userId: string,
  filters: GameListFilters,
): Prisma.GameEntryWhereInput {
  const q = searchTerm(filters);
  const statuses = parseEnumList(
    filters.statuses ?? [],
    [...Object.values(GameStatus), SESSION_FILTER_PAUSED],
    "status",
  );
  const persistedStatuses = statuses.filter(
    (status) => status !== SESSION_FILTER_PAUSED,
  ) as DbGameStatus[];
  const statusFilters: Prisma.GameEntryWhereInput[] = [];

  if (persistedStatuses.length > 0) {
    statusFilters.push({ status: { in: persistedStatuses } });
  }

  if (statuses.includes(SESSION_FILTER_PAUSED)) {
    statusFilters.push(pausedStatusClause(GameStatus.PLAYING, new Date()));
  }

  return {
    userId,
    AND: statusFilters.length > 0 ? [{ OR: statusFilters }] : undefined,
    favorite: filters.favorite ? true : undefined,
    ...possessionWhere(filters),
    platform: filters.platforms?.length ? { in: filters.platforms } : undefined,
    gameItem: q ? { title: titleContains(q) } : undefined,
  };
}
