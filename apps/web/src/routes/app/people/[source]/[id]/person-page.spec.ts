import type { CreatorWorkDto } from "#lib/api/generated/contracts.js";
import { describe, expect, it } from "vitest";
import {
  bySeries,
  mixesTypes,
  splitCredits,
  visibleWorks,
} from "./person-page";

const work = (
  sourceId: string,
  extra: Partial<CreatorWorkDto> = {},
): CreatorWorkDto => ({
  domain: "MEDIA",
  type: "MOVIE",
  sourceId,
  title: sourceId,
  year: null,
  releaseDate: null,
  coverUrl: null,
  isAdult: false,
  jobs: [],
  character: null,
  episodeCount: null,
  genreIds: [],
  upcoming: false,
  kind: "WORK",
  editionCount: null,
  series: null,
  versionKind: null,
  status: null,
  ...extra,
});

// As the API sends them: oldest first, the undated announcement last.
const works = [
  work("dune", { releaseDate: "2021-09-15", status: "COMPLETED" }),
  work("prophecy", { type: "SERIES", releaseDate: "2024-11-17" }),
  work("messiah", { upcoming: true }),
];

describe("visibleWorks", () => {
  it("puts the newest first, announcements leading", () => {
    const ids = visibleWorks(works, {
      type: "ALL",
      inLibrary: false,
      order: "newest",
    }).map((w) => w.sourceId);

    expect(ids).toEqual(["messiah", "prophecy", "dune"]);
  });

  it("keeps the API's order oldest first, without reordering its input", () => {
    const input = [...works];

    visibleWorks(input, { type: "ALL", inLibrary: false, order: "newest" });
    const ids = visibleWorks(input, {
      type: "ALL",
      inLibrary: false,
      order: "oldest",
    }).map((w) => w.sourceId);

    expect(ids).toEqual(["dune", "prophecy", "messiah"]);
  });

  it("filters by type and by presence in the library", () => {
    const series = visibleWorks(works, {
      type: "SERIES",
      inLibrary: false,
      order: "oldest",
    });
    const tracked = visibleWorks(works, {
      type: "ALL",
      inLibrary: true,
      order: "oldest",
    });

    expect(series.map((w) => w.sourceId)).toEqual(["prophecy"]);
    expect(tracked.map((w) => w.sourceId)).toEqual(["dune"]);
  });
});

describe("mixesTypes", () => {
  it("is true only when films and series both appear", () => {
    expect(mixesTypes(works)).toBe(true);
    expect(mixesTypes([works[0]])).toBe(false);
  });
});

describe("splitCredits", () => {
  it("keeps works and shorts in the tabs, and lists each appearance once, newest first", () => {
    const { tabs, mentions } = splitCredits([
      {
        key: "DIRECTING",
        works: [work("next-floor", { kind: "SHORT" }), work("dune")],
      },
      {
        key: "ACTING",
        works: [
          work("lucid-dreams", {
            kind: "DOCUMENTARY",
            releaseDate: "2014-06-24",
          }),
          work("late-show", {
            type: "SERIES",
            kind: "TV_APPEARANCE",
            releaseDate: "2015-09-08",
          }),
          work("screening", { kind: "DOCUMENTARY" }),
        ],
      },
      {
        key: "CREW",
        works: [
          work("lucid-dreams", { kind: "THANKS", releaseDate: "2014-06-24" }),
        ],
      },
    ]);

    expect(tabs).toEqual([
      {
        key: "DIRECTING",
        works: [
          expect.objectContaining({ sourceId: "next-floor" }),
          expect.objectContaining({ sourceId: "dune" }),
        ],
      },
    ]);
    expect(mentions.map((w) => [w.sourceId, w.kind])).toEqual([
      ["screening", "DOCUMENTARY"],
      ["late-show", "TV_APPEARANCE"],
      ["lucid-dreams", "DOCUMENTARY"],
    ]);
  });
});

describe("books", () => {
  const discworld = (position: number) => ({
    key: "OL339711L",
    name: "Discworld",
    position,
  });
  const books = [
    work("mort", { editionCount: 61, series: discworld(4) }),
    work("colour", { editionCount: 93, series: discworld(1) }),
    work("strata", { editionCount: 21 }),
    work("long-earth", {
      editionCount: 14,
      series: { key: "OL342589L", name: "The Long Earth", position: 1 },
    }),
  ];

  it("puts the most published first", () => {
    const ids = visibleWorks(books, {
      type: "ALL",
      inLibrary: false,
      order: "known",
    }).map((w) => w.sourceId);

    expect(ids).toEqual(["colour", "mort", "strata", "long-earth"]);
  });

  it("gathers a series in reading order, a lone volume staying with the rest", () => {
    const { series, others } = bySeries(books);

    expect(series).toEqual([
      {
        key: "OL339711L",
        name: "Discworld",
        works: [
          expect.objectContaining({ sourceId: "colour" }),
          expect.objectContaining({ sourceId: "mort" }),
        ],
      },
    ]);
    expect(others.map((w) => w.sourceId)).toEqual(["strata", "long-earth"]);
  });
});
