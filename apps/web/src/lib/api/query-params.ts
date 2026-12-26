import { getLocale } from "#lib/paraglide/runtime.js";
import type { LoanFilter, SortOrder } from "@loomkeep/shared/contracts";
import type { OwnershipStatus } from "@loomkeep/shared/enums";

export function pageParam(page: number | undefined): string | undefined {
  return page !== undefined && page > 1 ? String(page) : undefined;
}

export function limitParam(limit: number | undefined): string | undefined {
  return limit ? String(limit) : undefined;
}

/** The filters every library takes. */
export interface LibraryFilters<Status, Sort> {
  /** Only the entries lent out, or borrowed and to give back. */
  loan?: LoanFilter;
  /** The possession statuses kept, NONE being the unset one. */
  ownership?: OwnershipStatus[];
  query?: string;
  favorite?: boolean;
  statuses?: Status[];
  sort?: Sort;
  order?: SortOrder;
  page?: number;
}

/** What a library and its pile filter on alike. */
export const libraryFilterQuery = <Status>(
  filters: LibraryFilters<Status, unknown>,
) => ({
  lang: getLocale(),
  q: filters.query,
  favorite: filters.favorite ? "true" : undefined,
  loan: filters.loan,
  ownership: filters.ownership,
  status: filters.statuses,
});

/** The order and page of a library, which its pile has no use for. */
export const libraryPageQuery = <Sort>(
  filters: LibraryFilters<unknown, Sort>,
) => ({
  sort: filters.sort,
  order: filters.order,
  page: pageParam(filters.page),
});
