import { type MusicSortKey } from "@loomkeep/shared/contracts";
import { MusicStatus } from "@loomkeep/shared/enums";
import type { Prisma } from "@prisma/client";
import { parseEnumList } from "../common/parse-enum-param.util";
import { compareTitles, timeMs } from "../common/sort.util";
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
type MusicRow = Pick<
  MusicEntryResponseDto,
  "id" | "status" | "rating" | "startedAt" | "finishedAt" | "createdAt"
> & {
  album: Pick<MusicItemResponseDto, "title" | "artists"> & {
    releaseDate: string | null;
  };
};

/** The shared list filters, plus the release types kept. */
export interface MusicListFilters extends ListEntriesFilters {
  albumTypes?: string[];
}

export const MUSIC_ROW_SELECT = {
  id: true,
  musicItemId: true,
  status: true,
  startedAt: true,
  finishedAt: true,
  createdAt: true,
  musicItem: { select: { title: true, artists: true, releaseDate: true } },
} satisfies Prisma.MusicEntrySelect;

// The sorts on a stored column, which Postgres pages itself. Unset dates go
// last in the natural (newest first) order, where `timeMs` ranks them.
export const MUSIC_SQL_SORTS: Partial<
  Record<
    MusicSortKey,
    (asc: boolean) => Prisma.MusicEntryOrderByWithRelationInput[]
  >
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
  sort: MusicSortKey,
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
    case "finished":
      return timeMs(b.finishedAt) - timeMs(a.finishedAt);
    case "started":
      return timeMs(b.startedAt) - timeMs(a.startedAt);
    case "released":
      return timeMs(b.album.releaseDate) - timeMs(a.album.releaseDate);
    case "status":
      return (
        MUSIC_STATUS_SORT_ORDER.indexOf(a.status) -
        MUSIC_STATUS_SORT_ORDER.indexOf(b.status)
      );
    case "added":
      return b.createdAt.localeCompare(a.createdAt);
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
