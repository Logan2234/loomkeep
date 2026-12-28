import { withSearchParams } from "#lib/shell/url-params.js";
import { Domain } from "@loomkeep/shared/enums";
import { describe, expect, it } from "vitest";
import { cacheDomains, parseCacheFilters } from "./cache-filters";

const OFFERED = [Domain.MEDIA, Domain.GAMES, Domain.BOOKS];

describe("parseCacheFilters", () => {
  it("falls back to the first domain the instance offers", () => {
    const params = new URLSearchParams("domain=MEDIA");

    expect(parseCacheFilters(params, [Domain.BOOKS]).domain).toBe(Domain.BOOKS);
  });

  it("restores all stable cache filters from a URL", () => {
    const params = new URLSearchParams(
      "domain=BOOKS&sort=title&orphans=1&q=Dune",
    );

    expect(parseCacheFilters(params, OFFERED)).toEqual({
      domain: Domain.BOOKS,
      sort: "title",
      orphansOnly: true,
      search: "Dune",
    });
  });

  it("falls back to usable defaults for invalid or unavailable values", () => {
    const params = new URLSearchParams(
      "domain=BOARDGAMES&sort=unknown&orphans=false",
    );

    expect(parseCacheFilters(params, OFFERED)).toEqual({
      domain: Domain.MEDIA,
      sort: "stale",
      orphansOnly: false,
      search: "",
    });
  });

  it("round-trips filters without dropping unrelated URL parameters", () => {
    const url = new URL(
      "https://loomkeep.app/app/admin/cache?source=dashboard",
    );
    const next = new URL(
      withSearchParams(url, {
        domain: "GAMES",
        sort: "recent",
        orphans: "1",
        q: "Zelda",
      }),
      url,
    );

    expect(next.searchParams.get("source")).toBe("dashboard");
    expect(parseCacheFilters(next.searchParams, OFFERED)).toEqual({
      domain: Domain.GAMES,
      sort: "recent",
      orphansOnly: true,
      search: "Zelda",
    });
  });
});

describe("cacheDomains", () => {
  it("keeps a closed domain only while its cache holds items", () => {
    const offered = (domain: Domain) => domain === Domain.MEDIA;

    expect(
      cacheDomains(offered, [
        { domain: Domain.MEDIA, items: 0 },
        { domain: Domain.GAMES, items: 3 },
        { domain: Domain.BOOKS, items: 0 },
      ]),
    ).toEqual([Domain.MEDIA, Domain.GAMES]);
  });
});
