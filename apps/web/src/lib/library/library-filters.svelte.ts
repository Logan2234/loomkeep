import type { SavedViewFiltersDto } from "#lib/api/generated/contracts.js";
import { type SelectOption } from "#lib/types/select-option.js";
import { debounce, SEARCH_DEBOUNCE_MS } from "#lib/ui/debounce.js";
import {
  LOAN_FILTERS,
  type LoanFilter,
  type MusicAlbumType,
  PODCAST_BACKLOG_FILTERS,
  type PodcastBacklogFilter,
  type SavedViewDomain,
  type SortOrder,
} from "@loomkeep/shared/contracts";
import type { MediaType, OwnershipStatus } from "@loomkeep/shared/enums";
import { filtersToSearchParams } from "./saved-views";

/** Each domain's extra filter: media's types, games' platforms… */
interface ExtraFilter {
  MEDIA: MediaType[];
  GAMES: string[];
  /** Only what anyone can read online for free. */
  BOOKS: boolean;
  MUSIC: MusicAlbumType[];
  /** Only the shows with episodes waiting, or with none. */
  PODCASTS: PodcastBacklogFilter | null;
}

export interface LibraryLoadParams<
  D extends SavedViewDomain = SavedViewDomain,
  Status extends string = string,
  Sort extends string = string,
> {
  query: string;
  statuses: Status[];
  favoritesOnly: boolean;
  /** Only the entries lent out, or borrowed and to give back. */
  loan: LoanFilter | null;
  /** The possession statuses kept, NONE being the unset one. */
  ownership: OwnershipStatus[];
  /** MEDIA only: the titles one of the user's streaming services includes. */
  onMyServices: boolean;
  extra: ExtraFilter[D];
  sort: Sort;
  order: SortOrder;
  /** 1-indexed. */
  page: number;
}

/** The list's filters without its order: what a pile is summed over. */
export type PileLoadParams<
  D extends SavedViewDomain = SavedViewDomain,
  Status extends string = string,
> = Omit<LibraryLoadParams<D, Status>, "sort" | "order" | "page">;

interface LibraryFiltersOptions {
  domain: SavedViewDomain;
  defaultSort: string;
  sorts: () => SelectOption[];
  /** What the list shows while no status pill is picked. */
  unpickedStatuses: () => string[];
}

/** The page's address, as SvelteKit hands it: read-only. */
type ReadableParams = Pick<URLSearchParams, "get">;

const listParam = (params: ReadableParams, key: string) =>
  params.get(key)?.split(",").filter(Boolean) ?? [];

/**
 * What a library page is filtered and sorted by. Seeded from the address, so a
 * filtered view survives a real browser back navigation: the page keeps
 * `searchParams` in sync with it.
 */
export class LibraryFilters {
  /** The raw input; `queryFilter`, debounced, is what drives the fetch. */
  query = $state("");
  queryFilter = $state("");
  statuses = $state<string[]>([]);
  favoritesOnly = $state(false);
  loan = $state<LoanFilter | null>(null);
  ownership = $state<OwnershipStatus[]>([]);
  /** MEDIA only. */
  types = $state<MediaType[]>([]);
  /** GAMES only: the platforms played on. */
  platforms = $state<string[]>([]);
  /** MUSIC only: the release types kept (Album, EP, Single…). */
  albumTypes = $state<MusicAlbumType[]>([]);
  /** BOOKS only: books anyone can read online for free. */
  freeToRead = $state(false);
  /** PODCASTS only: the shows with episodes waiting, or with none. */
  backlog = $state<PodcastBacklogFilter | null>(null);
  /** MEDIA only: what the user's streaming services include. */
  onMyServices = $state(false);
  sort = $state("");
  reversed = $state(false);
  /** The saved view in use. */
  viewId = $state<string | null>(null);

  readonly #options: LibraryFiltersOptions;
  readonly #debouncedQuery = debounce(() => {
    this.queryFilter = this.query.trim();
  }, SEARCH_DEBOUNCE_MS);

  constructor(params: ReadableParams, options: LibraryFiltersOptions) {
    this.#options = options;
    this.query = this.queryFilter = params.get("q") ?? "";
    this.statuses = listParam(params, "status");
    this.favoritesOnly = params.get("fav") === "1";
    this.loan =
      LOAN_FILTERS.find((value) => value === params.get("loan")) ?? null;
    this.ownership = listParam(params, "ownership") as OwnershipStatus[];
    this.types = listParam(params, "type") as MediaType[];
    this.platforms = listParam(params, "platform");
    this.albumTypes = listParam(params, "release") as MusicAlbumType[];
    this.freeToRead = params.get("free") === "1";
    this.backlog =
      PODCAST_BACKLOG_FILTERS.find((v) => v === params.get("backlog")) ?? null;
    this.onMyServices = params.get("services") === "mine";
    this.sort = params.get("sort") ?? options.defaultSort;
    this.reversed = params.get("order") === "asc";
    this.viewId = params.get("view");
  }

  /** The filters as a saved view keeps them. */
  readonly current = $derived.by<SavedViewFiltersDto>(() => ({
    q: this.queryFilter,
    statuses: this.statuses,
    favorite: this.favoritesOnly,
    loan: this.loan ?? undefined,
    ownership: this.ownership,
    types: this.types,
    platforms: this.platforms,
    albumTypes: this.albumTypes,
    freeToRead: this.freeToRead,
    backlog: this.backlog ?? undefined,
    onMyServices: this.onMyServices,
    sort: this.sort,
    order: this.reversed ? "asc" : "desc",
  }));

  /** The pills picked, or else what the page shows unpicked. */
  readonly shownStatuses = $derived.by(() =>
    this.statuses.length > 0 ? this.statuses : this.#options.unpickedStatuses(),
  );

  // Each domain has at most one extra filter, opaque to the loaders.
  readonly #extra = $derived.by(() => {
    switch (this.#options.domain) {
      case "GAMES":
        return this.platforms;
      case "BOOKS":
        return this.freeToRead;
      case "MUSIC":
        return this.albumTypes;
      case "PODCASTS":
        return this.backlog;
      default:
        return this.types;
    }
  });

  readonly pileParams = $derived.by<PileLoadParams>(() => ({
    query: this.queryFilter,
    statuses: this.shownStatuses,
    favoritesOnly: this.favoritesOnly,
    loan: this.loan,
    ownership: this.ownership,
    onMyServices: this.onMyServices,
    extra: this.#extra,
  }));

  readonly listParams = $derived.by<Omit<LibraryLoadParams, "page">>(() => ({
    ...this.pileParams,
    sort: this.sort,
    order: this.reversed ? "asc" : "desc",
  }));

  readonly hasQuery = $derived.by(() => this.query.trim() !== "");
  /** The statuses show on the toolbar itself: this counts the rest. */
  readonly panelCount = $derived.by(
    () =>
      this.types.length +
      this.platforms.length +
      this.albumTypes.length +
      this.ownership.length +
      (this.favoritesOnly ? 1 : 0) +
      (this.freeToRead ? 1 : 0) +
      (this.backlog !== null ? 1 : 0) +
      (this.onMyServices ? 1 : 0) +
      (this.loan !== null ? 1 : 0),
  );

  /** Some statuses are left out while no pill is picked. */
  readonly narrowedUnpicked = $derived.by(
    () =>
      this.statuses.length === 0 && this.#options.unpickedStatuses().length > 0,
  );

  get searchParams(): URLSearchParams {
    const params = filtersToSearchParams(
      this.current,
      this.#options.defaultSort,
    );
    if (this.viewId) params.set("view", this.viewId);
    return params;
  }

  search(text: string) {
    this.query = text;
    this.#debouncedQuery.call();
  }

  toggleStatus(value: string) {
    this.statuses = this.statuses.includes(value)
      ? this.statuses.filter((v) => v !== value)
      : [...this.statuses, value];
  }

  sortBy(value: string) {
    if (this.sort === value) this.reversed = !this.reversed;
    else this.sort = value;
  }

  apply(filters: SavedViewFiltersDto) {
    const { sorts, defaultSort } = this.#options;
    this.query = this.queryFilter = filters.q ?? "";
    this.statuses = filters.statuses ?? [];
    this.favoritesOnly = filters.favorite ?? false;
    this.loan = filters.loan ?? null;
    this.ownership = filters.ownership ?? [];
    this.types = filters.types ?? [];
    this.platforms = filters.platforms ?? [];
    this.albumTypes = filters.albumTypes ?? [];
    this.freeToRead = filters.freeToRead ?? false;
    this.backlog = filters.backlog ?? null;
    this.onMyServices = filters.onMyServices ?? false;
    // A sort this library no longer offers falls back to its default.
    this.sort =
      sorts().find((option) => option.value === filters.sort)?.value ??
      defaultSort;
    this.reversed = filters.order === "asc";
  }

  /** The filters alone: the search and the sort stay. */
  clear() {
    this.statuses = [];
    this.favoritesOnly = false;
    this.freeToRead = false;
    this.backlog = null;
    this.onMyServices = false;
    this.loan = null;
    this.ownership = [];
    this.types = [];
    this.platforms = [];
    this.albumTypes = [];
  }

  reset() {
    this.clear();
    this.sort = this.#options.defaultSort;
    this.reversed = false;
    this.viewId = null;
  }
}
