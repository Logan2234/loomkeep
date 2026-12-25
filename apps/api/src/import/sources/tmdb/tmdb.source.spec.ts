import { vi } from "vitest";
import { ImportReviewWriter } from "../../import-review.writer";
import { MediaMatchResolver } from "../media/media-match-resolver";
import { TmdbImportSource } from "./tmdb.source";

const HEADER =
  "TMDb ID,IMDb ID,Type,Name,Release Date,Season Number,Episode Number,Rating,Your Rating,Date Rated";
const progress = { setTotal: vi.fn(), tick: vi.fn() };

function makeSource() {
  const upsertFromSource = vi.fn(
    (_source: string, sourceId: string, type: string) =>
      Promise.resolve({ id: `${type}-${sourceId}` }),
  );
  const mediaEntry = {
    findUnique: vi.fn().mockResolvedValue(null),
    upsert: vi.fn().mockResolvedValue({ id: "entry" }),
  };
  const setRating = vi.fn();
  const prisma = {
    mediaItem: {
      findUnique: vi.fn().mockResolvedValue(null),
      findUniqueOrThrow: vi.fn().mockResolvedValue({ type: "SERIES" }),
    },
    mediaExternalId: {
      findUnique: vi.fn().mockResolvedValue({ mediaItemId: "SERIES-1396" }),
    },
    mediaEntry,
    review: { findUnique: vi.fn().mockResolvedValue(null) },
  };
  const summary = (type: string, title: string) => (sourceId: string) =>
    Promise.resolve({
      source: "TMDB",
      sourceId,
      type,
      title,
      year: null,
      coverUrl: null,
    });
  const resolver = new MediaMatchResolver({
    getMovieSummaryByTmdbId: vi.fn(summary("MOVIE", "Mirror")),
    getSeriesSummaryByTmdbId: vi.fn(summary("SERIES", "Breaking Bad")),
  } as never);
  const source = new TmdbImportSource(
    prisma as never,
    { upsertFromSource } as never,
    resolver,
    new ImportReviewWriter(
      prisma as never,
      { setRating } as never,
      { setRating } as never,
    ),
  );
  return { source, upsertFromSource, mediaEntry, setRating };
}

describe("TmdbImportSource", () => {
  // TMDB numbers films and series apart: 1396 is both Mirror and Breaking Bad.
  it("writes a film and a series of the same number each as itself", async () => {
    const { source, upsertFromSource, mediaEntry, setRating } = makeSource();
    const parsed = source.parseInput(
      JSON.stringify([
        {
          name: "ratings.csv",
          text: [
            HEADER,
            "1396,,tv,Breaking Bad,2008-01-20,,,8.9,10,",
            "1396,,movie,Mirror,1975-03-07,,,8,9,",
          ].join("\n"),
        },
      ]),
    );

    const plan = await source.buildPlan("u1", parsed, progress);
    const items = plan.groups.flatMap((group) => group.items);
    expect(new Set(items.map((item) => item.key)).size).toBe(2);

    const report = await source.commit(
      "u1",
      parsed,
      plan,
      {
        include: new Set(items.map((item) => item.key)),
        statuses: new Map(),
        overrides: new Map(),
        overwrite: false,
      },
      progress,
    );

    expect(report.tiles.find((tile) => tile.id === "failed")).toBeUndefined();
    expect(
      mediaEntry.upsert.mock.calls.map(([{ create }]) => [
        create.mediaItemId,
        create.status,
      ]),
    ).toEqual([
      ["SERIES-1396", "WATCHING"],
      ["MOVIE-1396", "COMPLETED"],
    ]);
    expect(
      setRating.mock.calls.map(([, , target, rating]) => [target, rating]),
    ).toEqual([
      ["SERIES-1396", 10],
      ["MOVIE-1396", 9],
    ]);
    expect(upsertFromSource).toHaveBeenCalledWith("TMDB", "1396", "SERIES");
    expect(upsertFromSource).toHaveBeenCalledWith("TMDB", "1396", "MOVIE");
  });
});
