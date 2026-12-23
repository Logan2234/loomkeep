import type { ApiV1HistoryEventResponseDto } from "./dto/api-v1-history-event-response.dto";

import { vi } from "vitest";
import { ValidationException } from "../../common/validation.exception";
import {
  HistoryV1Service,
  historyRange,
  newestFirst,
} from "./history-v1.service";

describe("historyRange", () => {
  it("includes the whole day of a bare end date", () => {
    expect(historyRange("2026-09-01", "2026-09-30")).toEqual({
      gte: new Date("2026-09-01T00:00:00Z"),
      lt: new Date("2026-10-01T00:00:00Z"),
    });
  });

  it("excludes an end date-time itself", () => {
    expect(historyRange(undefined, "2026-09-30T12:00:00Z")).toEqual({
      gte: undefined,
      lt: new Date("2026-09-30T12:00:00Z"),
    });
  });

  it("rejects an end that isn't after the start", () => {
    expect(() => historyRange("2026-09-30", "2026-09-29")).toThrow(
      ValidationException,
    );
  });
});

describe("newestFirst", () => {
  const event = (id: string, date: string | null) =>
    ({ id, date }) as ApiV1HistoryEventResponseDto;

  it("puts the newest first and undated events last", () => {
    const events = [
      event("a", null),
      event("b", "2026-09-01T00:00:00.000Z"),
      event("c", "2026-09-02T00:00:00.000Z"),
    ];
    expect(events.sort(newestFirst).map((e) => e.id)).toEqual(["c", "b", "a"]);
  });

  it("breaks a tie on the id, so a merge across tables stays stable", () => {
    const date = "2026-09-01T00:00:00.000Z";
    expect(
      [event("a", date), event("b", date)].sort(newestFirst).map((e) => e.id),
    ).toEqual(["b", "a"]);
  });
});

describe("HistoryV1Service album relistens", () => {
  it("numbers an album's relistens after its first listen", async () => {
    const album = {
      id: "album-1",
      title: "Discovery",
      artists: ["Daft Punk"],
      coverUrl: null,
      canonicalSource: "MUSICBRAINZ",
      runtimeMin: 61,
      externalIds: [{ source: "MUSICBRAINZ", externalId: "mbid-1" }],
    };
    const prisma = {
      musicEntry: {
        findMany: vi.fn().mockResolvedValue([
          {
            id: "entry-1",
            finishedAt: new Date("2026-01-01T00:00:00Z"),
            musicItem: album,
          },
        ]),
      },
      musicRelisten: {
        findMany: vi
          .fn()
          .mockResolvedValueOnce([
            {
              id: "r1",
              finishedAt: new Date("2026-03-01T00:00:00Z"),
              musicEntryId: "entry-1",
              musicEntry: { musicItem: album },
            },
          ])
          .mockResolvedValueOnce([{ id: "r1", musicEntryId: "entry-1" }]),
      },
    };
    const service = new HistoryV1Service(
      { get: () => "https://loomkeep.test" } as never,
      prisma as never,
      { entryDomain: vi.fn().mockResolvedValue("MUSIC") } as never,
      {
        languageFor: vi.fn(),
        translateWorks: vi.fn(),
      } as never,
    );

    const history = await service.forEntry("u1", "entry-1", {
      page: 1,
      limit: 10,
    });

    expect(
      history.items.map((event) => [event.id, event.type, event.cycle]),
    ).toEqual([
      ["r1", "ALBUM_LISTENED", 2],
      ["entry-1", "ALBUM_LISTENED", 1],
    ]);
  });
});
