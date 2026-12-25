import type { SavedViewDomain } from "@loomkeep/shared/contracts";
import {
  readLibraryColumns,
  writeLibraryColumns,
  type LibraryColumn,
} from "./library-view";

/** Which of its columns a library's table shows, remembered on this device. */
export class LibraryColumns<T> {
  readonly #domain: SavedViewDomain;
  readonly #all: () => LibraryColumn<T>[];
  /** Null until customised. */
  #picked = $state<string[] | null>(null);

  constructor(domain: SavedViewDomain, all: () => LibraryColumn<T>[]) {
    this.#domain = domain;
    this.#all = all;
    this.#picked = readLibraryColumns(domain);
  }

  readonly #visible = $derived.by(
    () =>
      this.#picked ??
      this.#all()
        .filter((column) => !column.defaultHidden)
        .map((column) => column.key),
  );

  readonly shown = $derived.by(() =>
    this.#all().filter((column) => this.#isShown(column)),
  );

  readonly menu = $derived.by(() =>
    this.#all().map((column) => ({
      key: column.key,
      label: column.label,
      visible: this.#isShown(column),
      locked: column.kind === "title",
    })),
  );

  #isShown(column: LibraryColumn<T>) {
    return column.kind === "title" || this.#visible.includes(column.key);
  }

  toggle(key: string) {
    this.#picked = this.#visible.includes(key)
      ? this.#visible.filter((k) => k !== key)
      : [...this.#visible, key];
    writeLibraryColumns(this.#domain, this.#picked);
  }

  reset() {
    this.#picked = null;
    writeLibraryColumns(this.#domain, null);
  }
}
