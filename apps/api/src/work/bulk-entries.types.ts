import type { BulkEntriesTargetBody } from "./dto/bulk-entries.dto";

/**
 * A bulk edit on a domain's library entries, whatever its statuses: what the
 * shared helpers of `bulk-entries.util.ts` read from each domain's body
 * (`BulkUpdateGameEntriesBody`…).
 */
export interface BulkUpdateEntries<
  Status extends string = string,
  Ownership extends string = string,
> extends BulkEntriesTargetBody {
  status?: Status;
  ownershipStatus?: Ownership;
  /** The detail that goes with `ownershipStatus` ("Netflix"); cleared when omitted. */
  ownershipSource?: string | null;
  favorite?: boolean;
  /** Adds the entries' works to this list. */
  listId?: string;
}
