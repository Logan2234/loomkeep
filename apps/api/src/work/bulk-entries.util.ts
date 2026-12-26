import { ErrorCode } from "@loomkeep/shared/catalog";
import { type ListItemTargetType } from "@loomkeep/shared/contracts";
import { HttpStatus } from "@nestjs/common";
import { AppException } from "../common/app.exception";
import type { ListItemService } from "../lists/list-item.service";
import type { BulkUpdateEntries } from "./bulk-entries.types";
import type {
  BulkEntriesResultResponseDto,
  BulkEntriesTargetBody,
} from "./dto/bulk-entries.dto";
import type { ListEntriesFilters } from "./entry-lifecycle.util";

/** An entry as a bulk update needs it, whatever its domain. */
export interface BulkEntryRow {
  id: string;
  /** The tracked work's id, what a list item points to. */
  itemId: string;
  status: string;
  favorite: boolean;
  ownershipStatus: string;
  ownershipSource: string | null;
}

/** The entry fields a bulk update writes through the domain's own updateEntry. */
export interface BulkEntryPatch {
  status?: string;
  favorite?: boolean;
  ownershipStatus?: string;
  ownershipSource?: string | null;
}

/**
 * How many entries one call takes when the target is the filters: the app
 * chains the calls, so no request walks a whole library (each entry is a
 * full update, with its XP and activity) past the proxy's timeout.
 */
const BULK_FILTER_BATCH = 100;

/**
 * The order and size of a filter-wide target's batch: by id, one row
 * more than a batch to tell whether another follows. An explicit selection
 * (capped by BULK_ENTRIES_MAX_IDS) is taken whole.
 */
export function filterBatchQuery(target: BulkEntriesTargetBody) {
  return target.filters
    ? { orderBy: { id: "asc" as const }, take: BULK_FILTER_BATCH + 1 }
    : null;
}

/** The `where` that resumes a filter-wide target after its previous batch. */
function afterCursor(target: BulkEntriesTargetBody) {
  return target.filters && target.after ? { id: { gt: target.after } } : {};
}

/** The `where` of a bulk target: the ids named, or the next batch the filters match. */
export function bulkTargetWhere<Where>(
  userId: string,
  target: BulkEntriesTargetBody,
  entryWhere: (userId: string, filters: ListEntriesFilters) => Where,
) {
  return target.filters
    ? { AND: [entryWhere(userId, target.filters), afterCursor(target)] }
    : { userId, id: { in: target.ids ?? [] } };
}

/** Cuts a filter-wide target's rows to one batch, and says where the next starts. */
export function splitBatch<T extends { id: string }>(
  rows: T[],
  target: BulkEntriesTargetBody,
): { batch: T[]; next: string | null } {
  if (!target.filters || rows.length <= BULK_FILTER_BATCH) {
    return { batch: rows, next: null };
  }

  const batch = rows.slice(0, BULK_FILTER_BATCH);
  return { batch, next: batch[batch.length - 1].id };
}

/** Rejects a bulk request that doesn't name exactly one target. */
export function assertBulkTarget(dto: BulkEntriesTargetBody): void {
  if ((dto.ids === undefined) === (dto.filters === undefined)) {
    throw new AppException(
      HttpStatus.BAD_REQUEST,
      ErrorCode.LibraryBulkInvalid,
    );
  }
}

/** Rejects a bulk update that doesn't name exactly one target and one action. */
export function assertBulkUpdate(dto: BulkUpdateEntries): void {
  assertBulkTarget(dto);
  const actions = [dto.status, dto.ownershipStatus, dto.favorite, dto.listId];
  const strayOwnershipSource =
    dto.ownershipSource !== undefined && dto.ownershipStatus === undefined;

  if (
    strayOwnershipSource ||
    actions.filter((action) => action !== undefined).length !== 1
  ) {
    throw new AppException(
      HttpStatus.BAD_REQUEST,
      ErrorCode.LibraryBulkInvalid,
    );
  }
}

/**
 * Applies `apply` to each entry in turn — one after the other, so each one's
 * side effects (XP, achievements, activity) land exactly as a single update's
 * would. `apply` resolves false when the entry needed no change.
 */
export async function applyToEntries<T>(
  entries: T[],
  apply: (entry: T) => Promise<boolean>,
): Promise<Omit<BulkEntriesResultResponseDto, "next">> {
  let updated = 0;

  for (const entry of entries) {
    if (await apply(entry)) updated++;
  }

  return { updated, skipped: entries.length - updated };
}

/** Removes every targeted entry, each through the domain's own `remove`. */
export async function bulkDeleteEntries(
  target: BulkEntriesTargetBody,
  find: (
    batch: ReturnType<typeof filterBatchQuery>,
  ) => Promise<{ id: string }[]>,
  remove: (entryId: string) => Promise<unknown>,
): Promise<BulkEntriesResultResponseDto> {
  assertBulkTarget(target);
  const { batch, next } = splitBatch(
    await find(filterBatchQuery(target)),
    target,
  );
  const result = await applyToEntries(batch, async (entry) => {
    await remove(entry.id);
    return true;
  });
  return { ...result, next };
}

/**
 * Runs the one action `dto` carries on every entry, through the domain's own
 * single-entry operations. An entry already in the requested state is
 * skipped rather than written again, so it emits no duplicate activity.
 */
export function applyBulkUpdate(
  entries: BulkEntryRow[],
  dto: BulkUpdateEntries,
  ops: {
    update: (id: string, patch: BulkEntryPatch) => Promise<unknown>;
    addToList: (itemId: string, listId: string) => Promise<boolean>;
    /** Replaces the plain status write (media derives its status from viewings). */
    setStatus?: (entry: BulkEntryRow, status: string) => Promise<boolean>;
  },
): Promise<Omit<BulkEntriesResultResponseDto, "next">> {
  return applyToEntries(entries, async (entry) => {
    if (dto.listId !== undefined)
      return ops.addToList(entry.itemId, dto.listId);

    if (dto.status !== undefined) {
      if (entry.status === dto.status) return false;
      if (ops.setStatus) return ops.setStatus(entry, dto.status);
      await ops.update(entry.id, { status: dto.status });
      return true;
    }

    if (dto.favorite !== undefined) {
      if (entry.favorite === dto.favorite) return false;
      await ops.update(entry.id, { favorite: dto.favorite });
      return true;
    }

    if (dto.ownershipStatus !== undefined) {
      // Without a source, any previous one ("Netflix") goes: it described
      // the former way of owning the work.
      const source = dto.ownershipSource ?? null;
      if (
        entry.ownershipStatus === dto.ownershipStatus &&
        entry.ownershipSource === source
      )
        return false;
      await ops.update(entry.id, {
        ownershipStatus: dto.ownershipStatus,
        ownershipSource: source,
      });
      return true;
    }

    return false;
  });
}

/** Adds a work to a list like the unit action does; false when it's already there. */
export async function addToList(
  lists: ListItemService,
  userId: string,
  listId: string,
  targetType: ListItemTargetType,
  targetId: string,
): Promise<boolean> {
  try {
    await lists.addItem(userId, listId, { targetType, targetId });
    return true;
  } catch (err) {
    if (
      err instanceof AppException &&
      err.code === ErrorCode.ListItemAlreadyExists
    ) {
      return false;
    }

    throw err;
  }
}
