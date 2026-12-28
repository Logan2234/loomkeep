import { vi } from "vitest";
import type { DomainGateService } from "../users/domain-gate.service";
import { CalendarService } from "./calendar.service";

/** The domains open to the user, once crossed with the instance's. */
const gate = (domains = ["MEDIA", "GAMES", "MUSIC"]) =>
  ({
    getEnabledDomains: vi.fn().mockResolvedValue(domains),
  }) as unknown as DomainGateService;

describe("local movie release calendar", () => {
  afterEach(() => vi.useRealTimers());
  it("lists local releases independently of reminders and follows postponed dates", async () => {
    vi.useFakeTimers().setSystemTime(new Date("2026-10-03T12:00:00Z"));
    const movie = {
      id: "m1",
      type: "MOVIE",
      status: "Post Production",
      title: "Future movie",
      translations: [],
      canonicalSource: "TMDB",
      coverUrl: null,
      externalIds: [{ source: "TMDB", externalId: "1" }],
      movieReleaseDates: [
        { country: "US", date: "2026-10-04", type: 3 },
        { country: "FR", date: "2026-10-07", type: 3 },
      ],
    };
    const row = {
      id: "e1",
      mediaItem: movie,
      movieReleaseReminderAt: null,
      movieReleaseRegion: null,
    };
    const prisma = {
      episode: { findMany: vi.fn().mockResolvedValue([]) },
      $queryRaw: vi.fn().mockResolvedValue([{ id: "e1" }]),
      mediaEntry: { findMany: vi.fn().mockResolvedValue([row]) },
      gameEntry: { findMany: vi.fn().mockResolvedValue([]) },
      musicEntry: { findMany: vi.fn().mockResolvedValue([]) },
      user: {
        findUniqueOrThrow: vi
          .fn()
          .mockResolvedValue({ preferences: { watchRegion: "FR" } }),
      },
    };
    const service = new CalendarService(prisma as never, gate());
    expect(await service.getCalendar("u1")).toEqual([
      expect.objectContaining({
        entryId: "e1",
        seasonNumber: null,
        episodeNumber: null,
        airDate: "2026-10-07T00:00:00.000Z",
        releaseRegion: "FR",
        releaseType: "cinema",
        episodeAlertsMuted: true,
      }),
    ]);
    movie.movieReleaseDates[1].date = "2026-10-14";
    expect((await service.getCalendar("u1"))[0].airDate).toBe(
      "2026-10-14T00:00:00.000Z",
    );
    movie.movieReleaseDates.pop();
    expect(await service.getCalendar("u1")).toEqual([]);
  });

  it("lists a game dated to a month on its 1st, beside the episodes", async () => {
    const game = {
      id: "e2",
      releaseReminderAt: new Date("2026-09-01T00:00:00Z"),
      gameItem: {
        id: "g1",
        title: "Kingdom Hearts IV",
        coverUrl: null,
        canonicalSource: "IGDB",
        externalIds: [{ source: "IGDB", externalId: "113112" }],
        releaseDate: new Date("2026-11-01T00:00:00Z"),
        releaseDatePrecision: "MONTH",
      },
    };
    const gameEntryFindMany = vi.fn().mockResolvedValue([game]);
    const prisma = {
      episode: { findMany: vi.fn().mockResolvedValue([]) },
      $queryRaw: vi.fn().mockResolvedValue([]),
      mediaEntry: { findMany: vi.fn().mockResolvedValue([]) },
      gameEntry: { findMany: gameEntryFindMany },
      musicEntry: { findMany: vi.fn().mockResolvedValue([]) },
      user: {
        findUniqueOrThrow: vi
          .fn()
          .mockResolvedValue({ timezone: "UTC", preferences: null }),
      },
    };
    const service = new CalendarService(prisma as never, gate());

    expect(await service.getCalendar("u1")).toEqual([
      expect.objectContaining({
        mediaItem: null,
        game: expect.objectContaining({
          title: "Kingdom Hearts IV",
          sourceId: "113112",
        }),
        entryId: "e2",
        episodeAlertsMuted: false,
        releasePrecision: "MONTH",
        airDate: "2026-11-01T00:00:00.000Z",
      }),
    ]);
    // A vaguer date has no day to sit on; a disabled domain shows nothing.
    expect(gameEntryFindMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          gameItem: expect.objectContaining({
            releaseDatePrecision: { in: ["DAY", "MONTH"] },
          }),
        }),
      }),
    );
  });

  it("lists an album with a reminder-less entry muted, on its day (MUS-34)", async () => {
    const musicEntryFindMany = vi.fn().mockResolvedValue([
      {
        id: "e3",
        releaseReminderAt: null,
        musicItem: {
          id: "m1",
          title: "Discovery",
          artists: ["Daft Punk"],
          coverUrl: null,
          canonicalSource: "MUSICBRAINZ",
          externalIds: [{ source: "MUSICBRAINZ", externalId: "mbid-1" }],
          releaseDate: new Date("2099-03-12T00:00:00Z"),
          releaseDatePrecision: "DAY",
        },
      },
    ]);
    const prisma = {
      episode: { findMany: vi.fn().mockResolvedValue([]) },
      $queryRaw: vi.fn().mockResolvedValue([]),
      mediaEntry: { findMany: vi.fn().mockResolvedValue([]) },
      gameEntry: { findMany: vi.fn().mockResolvedValue([]) },
      musicEntry: { findMany: musicEntryFindMany },
      user: {
        findUniqueOrThrow: vi
          .fn()
          .mockResolvedValue({ timezone: "UTC", preferences: null }),
      },
    };
    const service = new CalendarService(prisma as never, gate());

    expect(await service.getCalendar("u1")).toEqual([
      expect.objectContaining({
        mediaItem: null,
        game: null,
        album: {
          id: "m1",
          sourceId: "mbid-1",
          title: "Discovery",
          artists: ["Daft Punk"],
          coverUrl: null,
        },
        entryId: "e3",
        episodeAlertsMuted: true,
        releasePrecision: "DAY",
        airDate: "2099-03-12T00:00:00.000Z",
      }),
    ]);
    expect(musicEntryFindMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          musicItem: expect.objectContaining({
            releaseDatePrecision: { in: ["DAY", "MONTH"] },
          }),
        }),
      }),
    );
  });

  // Six months of episodes from the user's own day, not 60 episodes from the
  // server's: a few daily shows used to hide every later episode (audit
  // 2026-11-14, BUG-05). Air dates are calendar days, so the bounds are too:
  // an instant would be cut to its UTC date, yesterday's east of Greenwich.
  it.each([
    ["Europe/Paris", "2026-11-15", "2027-05-17"],
    ["America/Los_Angeles", "2026-11-14", "2027-05-16"],
  ])(
    "lists six months of episodes from the user's own day in %s",
    async (timezone, from, to) => {
      vi.useFakeTimers().setSystemTime(new Date("2026-11-14T23:30:00Z"));
      const episodeFindMany = vi.fn().mockResolvedValue([]);
      const prisma = {
        episode: { findMany: episodeFindMany },
        $queryRaw: vi.fn().mockResolvedValue([]),
        mediaEntry: { findMany: vi.fn().mockResolvedValue([]) },
        gameEntry: { findMany: vi.fn().mockResolvedValue([]) },
        musicEntry: { findMany: vi.fn().mockResolvedValue([]) },
        user: {
          findUniqueOrThrow: vi
            .fn()
            .mockResolvedValue({ timezone, preferences: null }),
        },
      };

      await new CalendarService(prisma as never, gate()).getCalendar("u1");

      const [[query]] = episodeFindMany.mock.calls;
      expect(query.where.airDate).toEqual({
        gte: new Date(`${from}T00:00:00Z`),
        lt: new Date(`${to}T00:00:00Z`),
      });
      expect(query.take).toBe(500);
    },
  );

  it("flags the episode that ends its season", async () => {
    vi.useFakeTimers().setSystemTime(new Date("2026-11-20T10:00:00Z"));
    const mediaItem = {
      id: "m1",
      title: "Andor",
      translations: [],
      type: "SERIES",
      canonicalSource: "TMDB",
      externalIds: [{ source: "TMDB", externalId: "83867" }],
      entries: [{ id: "e1", episodeAlertsMuted: false }],
    };
    const episode = (number: number, episodeType: string | null) => ({
      number,
      title: null,
      translations: [],
      episodeType,
      airDate: new Date(`2026-11-2${number}T20:00:00Z`),
      season: { number: 2, mediaItemId: "m1", mediaItem },
    });
    const prisma = {
      episode: {
        findMany: vi
          .fn()
          .mockResolvedValue([episode(1, "standard"), episode(2, "finale")]),
      },
      $queryRaw: vi.fn().mockResolvedValue([]),
      mediaEntry: { findMany: vi.fn().mockResolvedValue([]) },
      gameEntry: { findMany: vi.fn().mockResolvedValue([]) },
      musicEntry: { findMany: vi.fn().mockResolvedValue([]) },
      user: {
        findUniqueOrThrow: vi
          .fn()
          .mockResolvedValue({ timezone: "UTC", preferences: null }),
      },
    };

    const [standard, finale] = await new CalendarService(
      prisma as never,
      gate(),
    ).getCalendar("u1");

    expect(standard.seasonFinale).toBeUndefined();
    expect(finale).toMatchObject({ episodeNumber: 2, seasonFinale: true });
    vi.useRealTimers();
  });

  it("names shows and episodes in the reader's language, when known", async () => {
    vi.useFakeTimers().setSystemTime(new Date("2026-12-27T10:00:00Z"));
    const episode = (number: number, translated: string | null) => ({
      number,
      title: `Episode title ${number}`,
      translations: translated ? [{ title: translated }] : [],
      episodeType: "standard",
      airDate: new Date("2026-12-28T00:00:00Z"),
      season: {
        number: 2,
        mediaItemId: "m1",
        mediaItem: {
          id: "m1",
          title: "Bad Monkey",
          type: "SERIES",
          canonicalSource: "TMDB",
          externalIds: [{ source: "TMDB", externalId: "130853" }],
          translations: [{ title: "Mauvais singe" }],
          entries: [{ id: "e1", episodeAlertsMuted: false }],
        },
      },
    });
    const findMany = vi
      .fn()
      .mockResolvedValue([episode(1, "Se faire Yancy"), episode(2, null)]);
    const prisma = {
      episode: { findMany },
      $queryRaw: vi.fn().mockResolvedValue([]),
      mediaEntry: { findMany: vi.fn().mockResolvedValue([]) },
      gameEntry: { findMany: vi.fn().mockResolvedValue([]) },
      musicEntry: { findMany: vi.fn().mockResolvedValue([]) },
      user: {
        findUniqueOrThrow: vi.fn().mockResolvedValue({
          timezone: "UTC",
          locale: "fr",
          preferences: null,
        }),
      },
    };

    const [first, second] = await new CalendarService(
      prisma as never,
      gate(),
    ).getCalendar("u1");

    expect(findMany.mock.calls[0][0].include.translations.where).toEqual({
      locale: "fr",
    });
    expect(first.mediaItem?.title).toBe("Mauvais singe");
    expect(first.episodeTitle).toBe("Se faire Yancy");
    expect(second.episodeTitle).toBe("Episode title 2");
    vi.useRealTimers();
  });

  // Every tracked film was loaded, release dates and all, to list the few
  // still to come (audit 2026-11-17, PRF-13).
  it("loads no film when none has a release still to come", async () => {
    const findMany = vi.fn();
    const prisma = {
      episode: { findMany: vi.fn().mockResolvedValue([]) },
      $queryRaw: vi.fn().mockResolvedValue([]),
      mediaEntry: { findMany },
      gameEntry: { findMany: vi.fn().mockResolvedValue([]) },
      musicEntry: { findMany: vi.fn().mockResolvedValue([]) },
      user: {
        findUniqueOrThrow: vi.fn().mockResolvedValue({ preferences: null }),
      },
    };
    const service = new CalendarService(prisma as never, gate());

    await expect(service.getCalendar("u1")).resolves.toEqual([]);
    expect(findMany).not.toHaveBeenCalled();
  });

  it("asks nothing of a domain closed to the user", async () => {
    const prisma = {
      episode: { findMany: vi.fn() },
      $queryRaw: vi.fn(),
      mediaEntry: { findMany: vi.fn() },
      gameEntry: { findMany: vi.fn() },
      musicEntry: { findMany: vi.fn() },
      user: {
        findUniqueOrThrow: vi
          .fn()
          .mockResolvedValue({ timezone: "UTC", preferences: null }),
      },
    };
    const service = new CalendarService(prisma as never, gate([]));

    expect(await service.getCalendar("u1")).toEqual([]);
    expect(prisma.episode.findMany).not.toHaveBeenCalled();
    expect(prisma.$queryRaw).not.toHaveBeenCalled();
    expect(prisma.gameEntry.findMany).not.toHaveBeenCalled();
    expect(prisma.musicEntry.findMany).not.toHaveBeenCalled();
  });
});
