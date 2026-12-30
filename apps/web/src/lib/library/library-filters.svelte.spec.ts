import type { SavedViewDomain } from "@loomkeep/shared/contracts";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { filterSwitches, filterTokens } from "./library-filter-controls";
import { LibraryFilters } from "./library-filters.svelte";

const SORTS = [
  { value: "added", label: "Added" },
  { value: "title", label: "Title" },
];

const filtersAt = (
  address: string,
  options: Partial<ConstructorParameters<typeof LibraryFilters>[1]> = {},
) =>
  new LibraryFilters(new URLSearchParams(address), {
    domain: "MEDIA",
    defaultSort: "added",
    sorts: () => SORTS,
    unpickedStatuses: () => [],
    ...options,
  });

describe("LibraryFilters", () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());

  it("writes back the address it was read from", () => {
    const address =
      "q=dune&status=PLANNED%2CWATCHING&fav=1&loan=LENT&ownership=NONE%2CDIGITAL&type=MOVIE&services=mine&sort=title&order=asc&view=v1";
    expect(filtersAt(address).searchParams.toString()).toBe(address);
    expect(filtersAt("").searchParams.toString()).toBe("");
  });

  it("hands the loaders its domain's own filter", () => {
    const address = "type=MOVIE&platform=PC&release=EP&free=1&backlog=LATE";
    const extra = (domain: SavedViewDomain) =>
      filtersAt(address, { domain }).listParams.extra;
    expect(extra("MEDIA")).toEqual(["MOVIE"]);
    expect(extra("GAMES")).toEqual(["PC"]);
    expect(extra("MUSIC")).toEqual(["EP"]);
    expect(extra("BOOKS")).toBe(true);
    expect(extra("PODCASTS")).toBe("LATE");
  });

  it("keeps the late podcasts or those up to date, never both", () => {
    const filters = filtersAt("backlog=LATE", { domain: "PODCASTS" });
    const [late, upToDate] = filterSwitches(filters, "PODCASTS", false);
    expect(late.checked).toBe(true);
    expect(filters.panelCount).toBe(1);

    upToDate.onChange(true);
    expect(filters.searchParams.get("backlog")).toBe("UP_TO_DATE");
    filterTokens(filters, [])[0].remove();
    expect(filters.backlog).toBeNull();
  });

  it("searches once typing settles", () => {
    const filters = filtersAt("");
    filters.search("du");
    filters.search(" dune ");
    expect(filters.hasQuery).toBe(true);
    expect(filters.listParams.query).toBe("");
    vi.runAllTimers();
    expect(filters.listParams.query).toBe("dune");
  });

  it("lists the unpicked statuses until a pill is picked", () => {
    const filters = filtersAt("", { unpickedStatuses: () => ["PLANNED"] });
    expect(filters.shownStatuses).toEqual(["PLANNED"]);
    expect(filters.narrowedUnpicked).toBe(true);
    filters.toggleStatus("COMPLETED");
    expect(filters.shownStatuses).toEqual(["COMPLETED"]);
    expect(filters.narrowedUnpicked).toBe(false);
  });

  it("takes a saved view whole, but for a sort no longer offered", () => {
    const filters = filtersAt("fav=1&type=MOVIE&sort=title&order=asc");
    filters.apply({ q: "dune", sort: "gone" });
    expect(filters.current).toMatchObject({
      q: "dune",
      favorite: false,
      types: [],
      sort: "added",
      order: "desc",
    });
  });

  it("clears the filters alone, and resets the sort and the view too", () => {
    const filters = filtersAt("status=PLANNED&fav=1&sort=title&view=v1");
    filters.clear();
    expect(filters.searchParams.toString()).toBe("sort=title&view=v1");
    filters.reset();
    expect(filters.searchParams.toString()).toBe("");
  });

  it("gives each of the panel's filters a token that removes it alone", () => {
    const filters = filtersAt(
      "type=MOVIE,TV&fav=1&loan=LENT&ownership=PHYSICAL",
    );
    const tokens = filterTokens(
      filters,
      [],
      [{ value: "PHYSICAL", label: "Physical" }],
    );
    expect(tokens.map((token) => token.key)).toEqual([
      "type-MOVIE",
      "type-TV",
      "favorites",
      "loan",
      "ownership-PHYSICAL",
    ]);
    expect(tokens.at(-1)?.label).toBe("Physical");
    expect(filters.panelCount).toBe(tokens.length);
    tokens[0].remove();
    expect(filters.searchParams.toString()).toBe(
      "fav=1&loan=LENT&ownership=PHYSICAL&type=TV",
    );
  });
});
