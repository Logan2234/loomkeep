import type {
  BulkEntriesTargetBody,
  SavedViewFiltersDto,
} from "#lib/api/generated/contracts.js";
import { m } from "#lib/paraglide/messages.js";
import { formatNumber } from "#lib/ui/format.js";
import { SvelteSet } from "svelte/reactivity";
import type { LibrarySelection } from "./library-view";

/**
 * A library's selection mode (UX-04), and which loaded entries show: the
 * removed ones stay hidden, not deleted, while their undo toast shows.
 */
export class LibrarySelectionState<T> implements LibrarySelection<T> {
  active = $state(false);
  /**
   * Every entry the filters match, loaded or not: sent as the filters
   * themselves, since the pages past the loaded ones have no ids here yet.
   */
  allMatching = $state(false);
  readonly #picked = new SvelteSet<string>();
  #anchor: string | null = null;
  readonly #hidden = new SvelteSet<string>();
  #hideAll = $state(false);

  readonly #keyOf: (entry: T) => string;
  readonly #loaded: () => T[];
  readonly #total: () => number;

  constructor(options: {
    keyOf: (entry: T) => string;
    loaded: () => T[];
    /** How many entries the filters match, loaded or not. */
    total: () => number;
  }) {
    this.#keyOf = options.keyOf;
    this.#loaded = options.loaded;
    this.#total = options.total;
  }

  readonly shown = $derived.by(() =>
    this.#hideAll
      ? []
      : this.#loaded().filter((entry) => !this.#hidden.has(this.#keyOf(entry))),
  );

  readonly count = $derived.by(() =>
    this.allMatching ? this.#total() : this.#picked.size,
  );

  readonly #everyLoaded = $derived.by(
    () => this.shown.length > 0 && this.shown.every((e) => this.#isPicked(e)),
  );

  /** The entries picked, null when some aren't loaded. */
  readonly picked = $derived.by(() =>
    this.allMatching ? null : this.shown.filter((e) => this.#isPicked(e)),
  );

  /** Every loaded entry is picked, and the filters match more. */
  readonly moreMatching = $derived.by(
    () => this.#everyLoaded && this.#total() > this.shown.length,
  );

  get allLoaded() {
    return this.allMatching || this.#everyLoaded;
  }

  get someLoaded() {
    return !this.#everyLoaded && this.shown.some((e) => this.#isPicked(e));
  }

  #isPicked(entry: T) {
    return this.#picked.has(this.#keyOf(entry));
  }

  has(entry: T) {
    return this.allMatching || this.#isPicked(entry);
  }

  toggle(entry: T, range: boolean) {
    const key = this.#keyOf(entry);
    if (this.allMatching) this.selectLoaded();

    const order = this.shown.map(this.#keyOf);
    const from = this.#anchor ? order.indexOf(this.#anchor) : -1;
    const to = order.indexOf(key);

    if (range && from >= 0 && to >= 0) {
      for (const k of order.slice(Math.min(from, to), Math.max(from, to) + 1))
        this.#picked.add(k);
    } else if (!this.#picked.delete(key)) {
      this.#picked.add(key);
    }

    this.#anchor = key;
  }

  /** Enters the mode with the entry picked. */
  start(entry: T) {
    this.active = true;
    if (!this.has(entry)) this.toggle(entry, false);
  }

  selectLoaded() {
    this.allMatching = false;
    for (const entry of this.shown) this.#picked.add(this.#keyOf(entry));
  }

  // Bound: the table hands it straight to its checkbox.
  readonly toggleLoaded = () => {
    if (this.allLoaded) this.clear();
    else this.selectLoaded();
  };

  clear() {
    this.#picked.clear();
    this.allMatching = false;
    this.#anchor = null;
  }

  exit() {
    this.active = false;
    this.clear();
  }

  /**
   * One button for the three steps: what's loaded, everything the filters
   * match, nothing.
   */
  get selectAll(): { label: string; onclick: () => void } {
    if (this.allMatching || (this.#everyLoaded && !this.moreMatching)) {
      return {
        label: m.library_clear_selection(),
        onclick: () => this.clear(),
      };
    }

    if (this.moreMatching) {
      return {
        label: m.library_select_all_matching({
          count: formatNumber(this.#total()),
        }),
        onclick: () => (this.allMatching = true),
      };
    }

    return {
      label: m.common_select_all(),
      onclick: () => this.selectLoaded(),
    };
  }

  /** What a bulk action applies to. */
  target(filters: SavedViewFiltersDto): BulkEntriesTargetBody {
    return this.allMatching ? { filters } : { ids: [...this.#picked] };
  }

  hidePicked() {
    if (this.allMatching) this.#hideAll = true;
    else for (const key of this.#picked) this.#hidden.add(key);
  }

  unhide() {
    this.#hidden.clear();
    this.#hideAll = false;
  }
}
