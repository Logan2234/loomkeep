import { type MusicSortKey } from "@loomkeep/shared/contracts";
import { MusicStatus } from "@loomkeep/shared/enums";
import type { Prisma } from "@prisma/client";
import { parseEnumList } from "../common/parse-enum-param.util";
import { compareTitles } from "../common/sort.util";
import type { ListEntriesFilters } from "../work/entry-lifecycle.util";
import {
  nullableDateSort,
  searchTerm,
  titleContains,
} from "../work/entry-lifecycle.util";
import { possessionWhere } from "../work/entry-loan.util";
import type { MusicEntryResponseDto } from "./dto/music-entry-response.dto";
import type { MusicItemResponseDto } from "./dto/music-item-response.dto";

const MUSIC_STATUS_SORT_ORDER = [
  "TO_LISTEN",
  "LISTENING",
  "LISTENED",
  "DROPPED",
] as const;

/** What ranking an album entry reads — a light slice of its DTO. */
type MusicRow = Pick<MusicEntryResponseDto, "id" | "status" | "rating"> & {
  album: Pick<MusicItemResponseDto, "title" | "artists">;
};

/** The shared list filters, plus the release types kept. */
export interface MusicListFilters extends ListEntriesFilters {
  albumTypes?: string[];
}

export const MUSIC_ROW_SELECT = {
  id: true,
  musicItemId: true,
  status: true,
  musicItem: { select: { title: true, artists: true } },
} satisfies Prisma.MusicEntrySelect;

/** The sorts on a stored column, which Postgres pages itself. */
type MusicSqlSort = "added" | "finished" | "started" | "released";

// Unset dates go last in the natural (newest first) order.
export const MUSIC_SQL_SORTS: Record<
  MusicSqlSort,
  (asc: boolean) => Prisma.MusicEntryOrderByWithRelationInput[]
> = {
  added: (asc) => [{ createdAt: asc ? "asc" : "desc" }],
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
      musicItem: {
        releaseDate: nullableDateSort(asc),
      },
    },
  ],
};

// Base comparator per criterion (its natural order); `order: "asc"` negates it.
export function compareMusicEntries(
  sort: Exclude<MusicSortKey, MusicSqlSort>,
  a: MusicRow,
  b: MusicRow,
  locale: string | undefined,
): number {
  switch (sort) {
    case "title":
      return compareTitles(a.album.title, b.album.title, locale);
    case "artist":
      return compareTitles(
        a.album.artists[0] ?? "",
        b.album.artists[0] ?? "",
        locale,
      );
    case "rating":
      return (b.rating ?? -1) - (a.rating ?? -1);
    case "status":
      return (
        MUSIC_STATUS_SORT_ORDER.indexOf(a.status) -
        MUSIC_STATUS_SORT_ORDER.indexOf(b.status)
      );
  }
}

/** The entries the list shows under the filters: its page, its counts, its bulk actions. */
export function musicEntryWhere(
  userId: string,
  filters: MusicListFilters,
): Prisma.MusicEntryWhereInput {
  const q = searchTerm(filters);
  const albumTypes = filters.albumTypes?.length
    ? { albumType: { in: filters.albumTypes } }
    : {};
  return {
    userId,
    status: filters.statuses?.length
      ? {
          in: parseEnumList(
            filters.statuses,
            Object.values(MusicStatus),
            "status",
          ),
        }
      : undefined,
    favorite: filters.favorite ? true : undefined,
    ...possessionWhere(filters),
    musicItem:
      q || filters.albumTypes?.length
        ? { ...(q ? { title: titleContains(q) } : {}), ...albumTypes }
        : undefined,
  };
}
