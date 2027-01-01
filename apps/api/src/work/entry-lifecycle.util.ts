import { ErrorCode } from "@loomkeep/shared/catalog";
import {
  LOAN_FILTERS,
  type LoanFilter,
  type PagedResult,
  type SortOrder,
} from "@loomkeep/shared/contracts";
import {
  ActivityType,
  type BookStatus,
  type Domain,
  type GameStatus,
  OwnershipStatus,
  type WorkTargetType,
} from "@loomkeep/shared/enums";
import { canPause } from "@loomkeep/shared/rules";
import { HttpStatus } from "@nestjs/common";
import type { Prisma } from "@prisma/client";

import { eraseUserCommentsOn } from "../comments/comment.writer";
import { AppException } from "../common/app.exception";
import { safeLang } from "../common/locale.util";
import { DEFAULT_PAGE_SIZE, parsePageQuery } from "../common/pagination.util";
import { isRecordNotFound } from "../common/prisma-error.util";
import type { PrismaService } from "../prisma/prisma.service";
import { deleteUserReviewsOn } from "../reviews/review.writer";
import { classifyStatusTransition } from "../social/activity-transition.util";
import type { ActivityService } from "../social/activity.service";
import type { ListEntriesQueryDto } from "./dto/list-entries-query.dto";

/**
 * What the four library domains (media, books, games, music) share of their
 * entry lifecycle.
 *
 * Each domain keeps its own service and its own Prisma delegate — the tables,
 * statuses and XP reasons genuinely differ. What lives here is the behaviour
 * that belongs to the product rather than to any one domain: the activity
 * matrix, the XP owed by a new entry, the list contract, and the
 * polymorphic Review/Comment cleanup an entry removal owes. Those are exactly
 * the places where a fix used to land in three domains out of four — the
 * `deleteEntry` comments about commit `0db5dc6` are that bug, found twice.
 *
 * Free functions taking the services they need, rather than a base class: a
 * base class could only own what all four agree on, and MEDIA disagrees on
 * nearly every Prisma call (seasons and episodes in the delete, batched
 * progress and translated titles in the list, a derived DORMANT status). It
 * would have covered the other three and left MEDIA out — the same failure
 * mode over again.
 */

/** Query contract shared by every library list endpoint. */
/** Refuses to pause a work that can't be (see `canPause`); a new one can. */
export function assertPausable(
  before: { status: string } | null,
  status: string | undefined,
): void {
  if (
    status === "PAUSED" &&
    before &&
    !canPause(before.status as GameStatus | BookStatus)
  ) {
    throw new AppException(HttpStatus.CONFLICT, ErrorCode.LibraryPauseRefused);
  }
}

/**
 * The finish date a write typed, or undefined. One equal to the entry's own
 * is a client echoing it back: on a reread, the entry keeps its first
 * finish, which must not date the new one.
 */
export function typedFinishOf(
  finishedAt: string | null | undefined,
  current: Date | null,
): Date | undefined {
  if (!finishedAt) return undefined;
  const typed = new Date(finishedAt);
  return typed.getTime() === current?.getTime() ? undefined : typed;
}

export interface ListEntriesFilters {
  q?: string;
  favorite?: boolean;
  statuses?: string[];
  sort?: string;
  order?: SortOrder;
  page?: number;
  limit?: number;
  /** The signed-in user's locale, when known — drives alphabetical collation. */
  lang?: string;
  /** Only the entries lent out, or borrowed and to give back. */
  loan?: LoanFilter;
  /** The possession statuses kept, NONE being the unset one; all when empty. */
  ownership?: OwnershipStatus[];
}

export function parseListEntriesQuery(
  query: ListEntriesQueryDto,
): ListEntriesFilters {
  const { page, limit } = parsePageQuery(
    query.page,
    query.limit,
    DEFAULT_PAGE_SIZE,
  );
  return {
    q: query.q,
    favorite: query.favorite === "true",
    statuses: query.status ?? [],
    sort: query.sort,
    order: query.order === "asc" ? "asc" : "desc",
    page,
    limit,
    lang: safeLang(query.lang),
    loan: LOAN_FILTERS.find((filter) => filter === query.loan),
    ownership: Object.values(OwnershipStatus).filter((status) =>
      query.ownership?.includes(status),
    ),
  };
}

export interface EntryStatusChange {
  prevStatus: string | null;
  nextStatus: string;
  prevFavorite: boolean;
  nextFavorite: boolean;
}

export interface EntryActivityTarget {
  userId: string;
  domain: Domain;
  targetType: WorkTargetType;
  targetId: string;
}

/**
 * The activity events a library write owes: a status milestone (via the shared
 * transition rules) and, separately, FAVORITED when a work is newly
 * favourited — profile timeline only, per the matrix.
 */
export async function emitEntryActivity(
  activity: ActivityService,
  target: EntryActivityTarget,
  change: EntryStatusChange,
): Promise<void> {
  const transition = classifyStatusTransition(
    target.domain,
    change.prevStatus,
    change.nextStatus,
  );

  if (transition) {
    await activity.emit({
      userId: target.userId,
      type: transition.type,
      domain: target.domain,
      targetType: target.targetType,
      targetId: target.targetId,
      homeFeed: transition.homeFeed,
    });
  }

  if (change.nextFavorite && !change.prevFavorite) {
    await activity.emit({
      userId: target.userId,
      type: ActivityType.FAVORITED,
      domain: target.domain,
      targetType: target.targetType,
      targetId: target.targetId,
      homeFeed: false,
    });
  }
}

/**
 * How one domain's list is filtered, ranked and loaded. `Row` is what ranking
 * reads — a light slice of the entry — and `T` the full DTO a page returns.
 */
type EntryListSpec<
  Row extends { id: string },
  T extends { id: string },
  K extends string,
  SqlKey extends K,
  Order,
> = {
  sortKeys: readonly K[];
  defaultSort: K;
  /** Natural order per criterion; `order: "asc"` negates it. */
  compare: (
    sort: Exclude<K, SqlKey>,
    a: Row,
    b: Row,
    locale: string | undefined,
  ) => number;
  /** Every matching entry as a light row, the most recently updated first. */
  rows: (sort: Exclude<K, SqlKey>) => Promise<Row[]>;
  /** The page's entries as full DTOs, in any order. */
  load: (ids: string[]) => Promise<T[]>;
} & (
  | {
      /**
       * The sorts Postgres can apply itself — a stored column, unset values
       * last in the natural order — as an `orderBy`, reversed when `asc`.
       */
      sqlSorts: Record<SqlKey, (asc: boolean) => Order>;
      /** One page of matching ids under `orderBy`, and how many match in all. */
      sqlPage: (
        orderBy: Order,
        skip: number,
        take: number,
      ) => Promise<{ ids: string[]; total: number }>;
      keep?: undefined;
    }
  | {
      sqlSorts?: undefined;
      sqlPage?: undefined;
      /** A filter Postgres can't apply — media's derived status. */
      keep?: (row: Row) => boolean;
    }
);

/**
 * One page of a library list, in two steps so that only the page is ever
 * loaded in full: first which entries make the page, then those entries.
 *
 * A stored-column sort lets Postgres pick the page. Any other — derived
 * (progress, effective status), read from another table (rating), or
 * alphabetical, whose locale-aware collation Postgres doesn't share — ranks
 * light rows of every matching entry here instead. Ties keep the most
 * recently updated entry first either way: `rows` comes in that order and
 * the sort is stable, and `sqlPage` breaks ties the same.
 */
export async function listEntryPage<
  Row extends { id: string },
  T extends { id: string },
  K extends string,
  Order,
  SqlKey extends K = never,
>(
  filters: ListEntriesFilters,
  spec: EntryListSpec<Row, T, K, SqlKey, Order>,
): Promise<PagedResult<T>> {
  // The key is taken from `sortKeys`, never from the query itself.
  const sort =
    spec.sortKeys.find((key) => key === filters.sort) ?? spec.defaultSort;
  const asc = filters.order === "asc";
  const { page, limit, skip } = parsePageQuery(
    filters.page?.toString(),
    filters.limit?.toString(),
    DEFAULT_PAGE_SIZE,
  );

  let ids: string[];
  let total: number;

  if (spec.sqlSorts && spec.sqlPage && Object.hasOwn(spec.sqlSorts, sort)) {
    const orderBy = spec.sqlSorts[sort as SqlKey](asc);
    ({ ids, total } = await spec.sqlPage(orderBy, skip, limit));
  } else {
    const rankedSort = sort as Exclude<K, SqlKey>;
    const rows = await spec.rows(rankedSort);
    const kept = spec.keep ? rows.filter(spec.keep) : rows;
    kept.sort((a, b) => {
      const c = spec.compare(rankedSort, a, b, filters.lang);
      return asc ? -c : c;
    });
    total = kept.length;
    ids = kept.slice(skip, skip + limit).map((row) => row.id);
  }

  const loaded = new Map((await spec.load(ids)).map((e) => [e.id, e]));
  return {
    items: ids.flatMap((id) => loaded.get(id) ?? []),
    total,
    hasMore: total > page * limit,
  };
}

/**
 * The order `rows` comes in and `sqlPage` breaks ties with — the id only to
 * make equal timestamps deterministic.
 */
export const RECENTLY_UPDATED_FIRST: [{ updatedAt: "desc" }, { id: "asc" }] = [
  { updatedAt: "desc" },
  { id: "asc" },
];

/** An `orderBy` on a date that may be unset: last in the natural (newest first) order. */
export const nullableDateSort = (asc: boolean) =>
  asc
    ? ({ sort: "asc", nulls: "first" } as const)
    : ({ sort: "desc", nulls: "last" } as const);

/**
 * A title search, matched literally and ignoring case — like the substring
 * match it replaced. Prisma hands `contains` to LIKE as is, so `%` and `_`
 * would otherwise be wildcards: "%" matched every title.
 */
export const titleContains = (q: string) => ({
  contains: q.replace(/[\\%_]/g, "\\$&"),
  mode: "insensitive" as const,
});

/** The search box's words, or nothing to filter on. */
export const searchTerm = (filters: ListEntriesFilters): string | undefined =>
  filters.q?.trim() || undefined;

/**
 * Loads an entry and refuses it unless it belongs to the caller — never an
 * implicit "track it for them". Someone else's entry is a 404 too, like a
 * saved view: an entry id leaked in a log or a screenshot then says nothing
 * about whether it still exists.
 */
export async function assertEntryOwnership<T extends { userId: string }>(
  userId: string,
  findEntry: () => Promise<T | null>,
): Promise<T> {
  const entry = await findEntry();

  if (!entry || entry.userId !== userId) {
    throw new AppException(
      HttpStatus.NOT_FOUND,
      ErrorCode.LibraryEntryNotFound,
    );
  }

  return entry;
}

/**
 * Deletes one replay (rewatch, replay or reread) after checking it belongs to
 * the caller, and revokes the XP it earned.
 */
export async function deleteOwnedReplay(args: {
  userId: string;
  replayId: string;
  /** Takes back the replay's XP (publishes its removal). Idempotent. */
  revoke: () => Promise<unknown>;
  findOwnerId: () => Promise<string | null>;
  remove: () => Promise<unknown>;
}): Promise<void> {
  const ownerId = await args.findOwnerId();

  // Someone else's replay is a 404 too, as for entries.
  if (ownerId !== args.userId) {
    throw new AppException(
      HttpStatus.NOT_FOUND,
      ErrorCode.LibraryReplayNotFound,
    );
  }

  // Revoke first: it is idempotent, so a delete that fails after it is
  // simply retried. The other order left the XP for good once the replay
  // was gone, since the retry 404s before reaching the revocation.
  await args.revoke();

  try {
    await args.remove();
  } catch (err) {
    // A concurrent delete got there first.
    if (isRecordNotFound(err)) {
      throw new AppException(
        HttpStatus.NOT_FOUND,
        ErrorCode.LibraryReplayNotFound,
      );
    }

    throw err;
  }
}

/**
 * The Review/Comment cleanup an entry removal owes, returned as operations the
 * caller splices into its own `$transaction` next to the entry delete and any
 * domain extras. Both tables point at the work through `WorkTarget`, not at
 * the entry, so nothing cascades to them when the entry goes.
 *
 * `targetIds` is every id the entry covers: the work itself for books, games
 * and music, plus its seasons and episodes for media. `targetTypes` names
 * their types: the ids alone would be enough to scope the rows (cuids are
 * globally unique), but both tables index `(targetType, targetId)`, which a
 * filter without the type can't use.
 */
export function polymorphicTargetCleanup(
  prisma: PrismaService,
  userId: string,
  targetTypes: WorkTargetType[],
  targetIds: string[],
): Prisma.PrismaPromise<unknown>[] {
  return [
    deleteUserReviewsOn(prisma, userId, targetTypes, targetIds),
    eraseUserCommentsOn(prisma, userId, targetTypes, targetIds),
  ];
}

export async function assertSessionOwnership<T>(
  userId: string,
  findSession: () => Promise<T | null>,
  ownerId: (session: T) => string,
): Promise<T> {
  const session = await findSession();
  if (!session)
    throw new AppException(
      HttpStatus.NOT_FOUND,
      ErrorCode.LibrarySessionNotFound,
    );
  if (ownerId(session) !== userId)
    throw new AppException(
      HttpStatus.FORBIDDEN,
      ErrorCode.LibrarySessionForbidden,
    );
  return session;
}
