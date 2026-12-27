import { ErrorCode } from "@loomkeep/shared/catalog";
import { HttpStatus } from "@nestjs/common";
import { vi } from "vitest";
import { AppException } from "../../../common/app.exception";
import type { ImportMovie, ImportShow } from "../../media-import-model";
import { MediaMatchResolver } from "./media-match-resolver";

const outage = () =>
  new AppException(
    HttpStatus.BAD_GATEWAY,
    ErrorCode.CatalogProviderUnavailable,
  );
const unknownId = () =>
  new AppException(HttpStatus.NOT_FOUND, ErrorCode.CatalogItemNotFound);

const DUNE = {
  source: "TMDB",
  sourceId: "438631",
  type: "MOVIE",
  title: "Dune",
  year: 2021,
  coverUrl: null,
  isAdult: false,
};
const MOVIE: ImportMovie = {
  title: "Dune",
  year: 2021,
  watched: true,
  watchedAt: null,
  rewatchedAt: [],
  externalIds: { tmdb: "438631", imdb: "tt1160419" },
};
const SHOW: ImportShow = {
  title: "Severance",
  externalIds: { tmdb: "95396", tvdb: "371980" },
  episodes: [],
};

function make() {
  const tmdb = {
    getSeriesSummaryByTmdbId: vi.fn().mockRejectedValue(unknownId()),
    findSeriesSummaryByTvdbId: vi.fn().mockResolvedValue(null),
    getMovieSummaryByTmdbId: vi.fn().mockRejectedValue(unknownId()),
    findMovieSummaryByImdbId: vi.fn().mockResolvedValue(null),
    search: vi.fn().mockResolvedValue([]),
  };
  return { tmdb, resolver: new MediaMatchResolver(tmdb as never) };
}

describe("MediaMatchResolver", () => {
  it("finds nothing for a title no lookup knows", async () => {
    const { resolver } = make();

    await expect(resolver.resolveMovie(MOVIE)).resolves.toBeNull();
    await expect(resolver.resolveShow(SHOW)).resolves.toBeNull();
  });

  it("doesn't pass an outage off as a title that doesn't exist", async () => {
    const { tmdb, resolver } = make();
    tmdb.search.mockRejectedValue(outage());
    tmdb.findSeriesSummaryByTvdbId.mockRejectedValue(outage());

    await expect(resolver.resolveMovie(MOVIE)).rejects.toMatchObject({
      code: ErrorCode.CatalogProviderUnavailable,
    });
    await expect(resolver.resolveShow(SHOW)).rejects.toMatchObject({
      code: ErrorCode.CatalogProviderUnavailable,
    });
  });

  it("still takes a later lookup's match after one failed", async () => {
    const { tmdb, resolver } = make();
    tmdb.getMovieSummaryByTmdbId.mockRejectedValue(outage());
    tmdb.findMovieSummaryByImdbId.mockResolvedValue(DUNE);

    await expect(resolver.resolveMovie(MOVIE)).resolves.toMatchObject({
      sourceId: "438631",
    });
  });
});
