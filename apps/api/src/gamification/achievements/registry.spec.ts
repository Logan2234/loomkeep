import { WORK_DOMAINS } from "@loomkeep/shared/catalog";
import { vi, type Mock } from "vitest";
import type { PrismaService } from "../../prisma/prisma.service";
import { checkPodcastMarathon } from "./checks/podcasts";
import {
  ACHIEVEMENT_LIST,
  ACHIEVEMENTS,
  checkAnniversary,
  checkBedsideBook,
  checkBigScreenTier,
  checkChatterboxTier,
  checkCinephileTier,
  checkComfortGame,
  checkContemporary,
  checkCrowdFavorite,
  checkCultFilm,
  checkCuratorTier,
  checkCuriousCat,
  checkDecadesTier,
  checkDoubleLife,
  checkEarlyBirdTier,
  checkEpisodeWatcherTier,
  checkFirstComment,
  checkFirstEpisode,
  checkFirstList,
  checkFirstTake,
  checkFollowersTier,
  checkFreshStart,
  checkFullCircle,
  checkFullInventory,
  checkGenresTier,
  checkGuiltyPleasure,
  checkHalloweenTier,
  checkHasFriends,
  checkHiddenGem,
  checkIcebreaker,
  checkLockedDown,
  checkMarathonTier,
  checkMemberSinceTier,
  checkNewYearFinish,
  checkNightOwlTier,
  checkNoFavorites,
  checkOmnivore,
  checkOneSided,
  checkPhoenix,
  checkPremiereSeance,
  checkProfileComplete,
  checkRepeatAlbum,
  checkStandingOvation,
  checkStreakTier,
  checkWelcomeBack,
  checkWellRounded,
  checkWorthTheWait,
} from "./registry";

const { computeOnboardingDoneMap } = vi.hoisted(() => ({
  computeOnboardingDoneMap: vi.fn(),
}));
vi.mock("../onboarding/onboarding.util", () => ({ computeOnboardingDoneMap }));

const CONTEXT = { domains: [...WORK_DOMAINS] };

const SIGNED_UP = {
  timezone: "UTC",
  createdAt: new Date("2024-01-01T00:00:00Z"),
};

describe("checkFirstEpisode", () => {
  it("unlocks once at least one EpisodeWatch exists", async () => {
    const prisma = {
      episodeWatch: { findFirst: vi.fn().mockResolvedValue({ id: "w1" }) },
    } as unknown as PrismaService;

    await expect(checkFirstEpisode(prisma, "user-1")).resolves.toEqual({
      unlocked: true,
    });
  });

  it("stays locked with no EpisodeWatch", async () => {
    const prisma = {
      episodeWatch: { findFirst: vi.fn().mockResolvedValue(null) },
    } as unknown as PrismaService;

    await expect(checkFirstEpisode(prisma, "user-1")).resolves.toEqual({
      unlocked: false,
    });
  });
});

describe("checkCinephileTier", () => {
  it("unlocks once the movie count reaches the tier's target, and reports progress either way", async () => {
    const count = vi.fn().mockResolvedValue(10);
    const prisma = { mediaEntry: { count } } as unknown as PrismaService;

    await expect(checkCinephileTier(10)(prisma, "user-1")).resolves.toEqual({
      unlocked: true,
      progress: { current: 10, target: 10 },
    });
    expect(count).toHaveBeenCalledWith({
      where: {
        userId: "user-1",
        status: "COMPLETED",
        mediaItem: { type: "MOVIE" },
      },
    });

    await expect(checkCinephileTier(50)(prisma, "user-1")).resolves.toEqual({
      unlocked: false,
      progress: { current: 10, target: 50 },
    });
  });
});

describe("ACHIEVEMENTS catalogue shape", () => {
  it("every entry's xpAward is on the scale", () => {
    // 15/50/150/400 by tier. A single stays under gold, which a metal shown
    // from its XP would otherwise give to an easy one.
    for (const def of ACHIEVEMENT_LIST) {
      expect(def.tier ? [15, 50, 150, 400] : [15, 25, 50]).toContain(
        def.xpAward,
      );
    }
  });

  it("every entry's key matches its registry object key", () => {
    for (const [registryKey, def] of Object.entries(ACHIEVEMENTS)) {
      expect(def.key).toBe(registryKey);
    }
  });

  it("every tiered family goes from bronze to gold, some up to platinum", () => {
    const byTier = new Map<string, string[]>();

    for (const def of ACHIEVEMENT_LIST) {
      if (!def.tierOf) continue;
      const arr = byTier.get(def.tierOf) ?? [];
      arr.push(def.key);
      byTier.set(def.tierOf, arr);
    }

    for (const [tierOf, keys] of byTier) {
      const tiers = ["bronze", "silver", "gold", "platinum"];
      expect(keys).toEqual(
        tiers.slice(0, Math.max(3, keys.length)).map((t) => `${tierOf}_${t}`),
      );
    }
  });

  it("every family declared under 'Social' in the [G3] plan is socialGated", () => {
    const socialKeys = [
      "first_comment",
      "chatterbox_bronze",
      "chatterbox_silver",
      "chatterbox_gold",
      "crowd_favorite",
      "standing_ovation",
      "first_list",
      "curator_bronze",
      "curator_silver",
      "curator_gold",
      "followers_bronze",
      "followers_silver",
      "followers_gold",
      "has_friends",
      "one_sided",
    ];

    for (const key of socialKeys) {
      expect(ACHIEVEMENTS[key].socialGated).toBe(true);
    }
  });

  it("every entry under 'Secrets' in the [G3] plan is secret", () => {
    const secretKeys = [
      "guilty_pleasure",
      "hidden_gem",
      "full_circle",
      "anniversary",
      "welcome_back",
      "phoenix",
      "double_life",
      "icebreaker",
      "first_take",
      "curious_cat",
      "new_year_finish",
      "one_sided",
      "no_favorites",
    ];

    for (const key of secretKeys) {
      expect(ACHIEVEMENTS[key].secret).toBe(true);
    }
  });
});

describe("checkEpisodeWatcherTier (representative of the volume-tier family)", () => {
  it("counts every EpisodeWatch row for the user, reports progress", async () => {
    const count = vi.fn().mockResolvedValue(500);
    const prisma = { episodeWatch: { count } } as unknown as PrismaService;

    await expect(
      checkEpisodeWatcherTier(500)(prisma, "user-1"),
    ).resolves.toEqual({
      unlocked: true,
      progress: { current: 500, target: 500 },
    });
    expect(count).toHaveBeenCalledWith({ where: { userId: "user-1" } });
  });
});

describe("checkMarathonTier", () => {
  const HOUR_MS = 60 * 60 * 1000;
  const check = (target: number, watchedAt: Date[]) =>
    checkMarathonTier(target)(
      {
        user: { findUnique: vi.fn().mockResolvedValue(SIGNED_UP) },
        episodeWatch: {
          findMany: vi
            .fn()
            .mockResolvedValue(watchedAt.map((date) => ({ watchedAt: date }))),
        },
      } as unknown as PrismaService,
      "user-1",
    );
  /** Ten episodes from `start` on, `stepMs` apart. */
  const ten = (start: string, stepMs: number) =>
    Array.from(
      { length: 10 },
      (_, i) => new Date(new Date(start).getTime() + i * stepMs),
    );

  it("counts the days with 10 episodes", async () => {
    const days = [
      ...ten("2026-01-01T08:00:00Z", HOUR_MS),
      ...ten("2026-01-05T08:00:00Z", HOUR_MS),
    ];
    await expect(check(1, days)).resolves.toEqual({
      unlocked: true,
      progress: { current: 2, target: 1 },
    });
    await expect(check(5, days)).resolves.toMatchObject({ unlocked: false });
  });

  it("ignores a season ticked at once", async () => {
    await expect(
      check(1, ten("2026-01-01T08:00:00Z", 0)),
    ).resolves.toMatchObject({ unlocked: false });
  });

  it("ignores 10 episodes spread across different days", async () => {
    await expect(
      check(1, ten("2026-01-01T08:00:00Z", 24 * HOUR_MS)),
    ).resolves.toMatchObject({ unlocked: false });
  });
});

describe("checkNightOwl / checkEarlyBird (hour-window family)", () => {
  it("counts the nights with a watch inside the 2h-4h window, local time", async () => {
    const prisma = {
      user: { findUnique: vi.fn().mockResolvedValue({ timezone: "UTC" }) },
      episodeWatch: {
        findMany: vi
          .fn()
          .mockResolvedValue([
            { watchedAt: new Date("2026-01-01T02:10:00Z") },
            { watchedAt: new Date("2026-01-01T03:00:00Z") },
            { watchedAt: new Date("2026-01-02T03:00:00Z") },
          ]),
      },
      mediaEntry: { findMany: vi.fn().mockResolvedValue([]) },
      movieReplay: { findMany: vi.fn().mockResolvedValue([]) },
      podcastListen: { findMany: vi.fn().mockResolvedValue([]) },
    } as unknown as PrismaService;

    await expect(checkNightOwlTier(1)(prisma, "user-1")).resolves.toEqual({
      unlocked: true,
      progress: { current: 2, target: 1 },
    });
  });

  it("stays locked outside the window", async () => {
    const prisma = {
      user: { findUnique: vi.fn().mockResolvedValue({ timezone: "UTC" }) },
      episodeWatch: {
        findMany: vi
          .fn()
          .mockResolvedValue([{ watchedAt: new Date("2026-01-01T12:00:00Z") }]),
      },
      mediaEntry: { findMany: vi.fn().mockResolvedValue([]) },
      movieReplay: { findMany: vi.fn().mockResolvedValue([]) },
      podcastListen: { findMany: vi.fn().mockResolvedValue([]) },
    } as unknown as PrismaService;

    await expect(checkEarlyBirdTier(1)(prisma, "user-1")).resolves.toEqual({
      unlocked: false,
      progress: { current: 0, target: 1 },
    });
  });
});

describe("behaviour achievements", () => {
  // An imported history tells of habits kept elsewhere: read alone, it would
  // unlock night_owl & co. the day it lands.
  it("only read activity dated after the account was created", async () => {
    const createdAt = new Date("2026-09-27T00:00:00Z");
    const prisma = {
      user: {
        findUnique: vi.fn().mockResolvedValue({ timezone: "UTC", createdAt }),
      },
      episodeWatch: { findMany: vi.fn().mockResolvedValue([]) },
      mediaEntry: { findMany: vi.fn().mockResolvedValue([]) },
      movieReplay: { findMany: vi.fn().mockResolvedValue([]) },
      podcastListen: { findMany: vi.fn().mockResolvedValue([]) },
    } as unknown as PrismaService;

    await checkNightOwlTier(1)(prisma, "user-1");

    expect(prisma.episodeWatch.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ watchedAt: { gte: createdAt } }),
      }),
    );
    expect(prisma.mediaEntry.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ finishedAt: { gte: createdAt } }),
      }),
    );
  });
});

describe("checkStreakTier", () => {
  it("computes the current episode-watch streak and reports it as progress", async () => {
    const now = new Date("2026-01-03T12:00:00Z");
    const prisma = {
      episodeWatch: {
        findMany: vi
          .fn()
          .mockResolvedValue([
            { watchedAt: new Date("2026-01-01T00:00:00Z") },
            { watchedAt: new Date("2026-01-02T00:00:00Z") },
            { watchedAt: new Date("2026-01-03T00:00:00Z") },
          ]),
      },
      gameSession: { findMany: vi.fn().mockResolvedValue([]) },
      bookSession: { findMany: vi.fn().mockResolvedValue([]) },
      musicEntry: { findMany: vi.fn().mockResolvedValue([]) },
      musicRelisten: { findMany: vi.fn().mockResolvedValue([]) },
      podcastListen: { findMany: vi.fn().mockResolvedValue([]) },
    } as unknown as PrismaService;

    vi.setSystemTime(now);
    await expect(checkStreakTier(3)(prisma, "user-1")).resolves.toEqual({
      unlocked: true,
      progress: { current: 3, target: 3 },
    });
    vi.useRealTimers();
  });

  it("counts an album's listens and relistens, and a podcast's, as days of activity", async () => {
    const prisma = {
      episodeWatch: { findMany: vi.fn().mockResolvedValue([]) },
      gameSession: { findMany: vi.fn().mockResolvedValue([]) },
      bookSession: { findMany: vi.fn().mockResolvedValue([]) },
      musicEntry: {
        findMany: vi
          .fn()
          .mockResolvedValue([
            { finishedAt: new Date("2026-01-01T20:00:00Z") },
            { finishedAt: null },
          ]),
      },
      musicRelisten: {
        findMany: vi
          .fn()
          .mockResolvedValue([
            { finishedAt: new Date("2026-01-02T20:00:00Z") },
          ]),
      },
      podcastListen: {
        findMany: vi
          .fn()
          .mockResolvedValue([
            { listenedAt: new Date("2026-01-03T08:00:00Z") },
          ]),
      },
    } as unknown as PrismaService;

    vi.setSystemTime(new Date("2026-01-03T22:00:00Z"));
    await expect(checkStreakTier(3)(prisma, "user-1")).resolves.toEqual({
      unlocked: true,
      progress: { current: 3, target: 3 },
    });
    vi.useRealTimers();
  });
});

describe("checkDecadesTier / checkGenresTier (exploration family)", () => {
  it("counts distinct decades across media/games/books", async () => {
    const prisma = {
      mediaEntry: {
        findMany: vi
          .fn()
          .mockResolvedValue([
            { mediaItem: { releaseDate: new Date("1995-01-01") } },
          ]),
      },
      gameEntry: {
        findMany: vi
          .fn()
          .mockResolvedValue([
            { gameItem: { releaseDate: new Date("2005-01-01") } },
          ]),
      },
      bookEntry: {
        findMany: vi.fn().mockResolvedValue([
          { bookItem: { releaseDate: new Date("1995-06-01") } }, // same decade as the movie above
        ]),
      },
    } as unknown as PrismaService;

    await expect(checkDecadesTier(2)(prisma, "user-1")).resolves.toEqual({
      unlocked: true,
      progress: { current: 2, target: 2 },
    });
  });

  it("counts distinct genres across media/games/books", async () => {
    const prisma = {
      mediaEntry: {
        findMany: vi
          .fn()
          .mockResolvedValue([{ mediaItem: { genres: ["Horror", "Drama"] } }]),
      },
      gameEntry: {
        findMany: vi
          .fn()
          .mockResolvedValue([{ gameItem: { genres: ["RPG"] } }]),
      },
      bookEntry: {
        findMany: vi
          .fn()
          .mockResolvedValue([{ bookItem: { genres: ["Drama"] } }]), // dupe, doesn't inflate the count
      },
    } as unknown as PrismaService;

    await expect(checkGenresTier(3)(prisma, "user-1")).resolves.toEqual({
      unlocked: true,
      progress: { current: 3, target: 3 },
    });
  });
});

const counting = (counts: Record<string, number>) =>
  Object.fromEntries(
    Object.entries(counts).map(([model, count]) => [
      model,
      { count: vi.fn().mockResolvedValue(count) },
    ]),
  ) as unknown as PrismaService;

describe("checkOmnivore", () => {
  it("asks for a title in every domain the instance offers", async () => {
    const prisma = counting({
      mediaEntry: 1,
      gameEntry: 1,
      bookEntry: 1,
      musicEntry: 1,
      podcastEntry: 0,
    });
    const four = ["MEDIA", "GAMES", "BOOKS", "MUSIC"] as const;

    await expect(
      checkOmnivore(prisma, "user-1", { domains: [...four, "PODCASTS"] }),
    ).resolves.toEqual({
      unlocked: false,
      progress: { current: 4, target: 5 },
    });
    // No podcast catalogue here: nobody could follow one.
    await expect(
      checkOmnivore(prisma, "user-1", { domains: [...four] }),
    ).resolves.toEqual({ unlocked: true, progress: { current: 4, target: 4 } });
  });

  it("isn't given away by an instance with a single domain", async () => {
    await expect(
      checkOmnivore(counting({ bookEntry: 9 }), "user-1", {
        domains: ["BOOKS"],
      }),
    ).resolves.toMatchObject({ unlocked: false });
  });
});

describe("checkBigScreenTier", () => {
  it("counts completed series/anime with 5+ real seasons", async () => {
    const bigSeries = { mediaItem: { seasons: Array(5).fill({ id: "s" }) } };
    const smallSeries = { mediaItem: { seasons: Array(2).fill({ id: "s" }) } };
    const prisma = {
      mediaEntry: {
        findMany: vi
          .fn()
          .mockResolvedValue(Array(5).fill(bigSeries).concat(smallSeries)),
      },
    } as unknown as PrismaService;

    await expect(checkBigScreenTier(5)(prisma, "user-1")).resolves.toEqual({
      unlocked: true,
      progress: { current: 5, target: 5 },
    });
  });
});

describe("checkWellRounded", () => {
  it("counts the domains with 10+ finished titles", async () => {
    const prisma = counting({
      mediaEntry: 10,
      gameEntry: 10,
      bookEntry: 10,
      musicEntry: 10,
      podcastEntry: 9,
    });

    await expect(checkWellRounded(prisma, "user-1", CONTEXT)).resolves.toEqual({
      unlocked: false,
      progress: { current: 4, target: 5 },
    });
  });
});

describe("checkPodcastMarathon", () => {
  const check = (hours: string[], durationSec: number) =>
    checkPodcastMarathon(
      {
        user: { findUnique: vi.fn().mockResolvedValue(SIGNED_UP) },
        podcastListen: {
          findMany: vi.fn().mockResolvedValue(
            hours.map((hour) => ({
              listenedAt: new Date(`2026-06-01T${hour}:00Z`),
              episode: { durationSec },
            })),
          ),
        },
      } as unknown as PrismaService,
      "user-1",
    );

  it("wants five hours of episodes in a day, not a list ticked at once", async () => {
    expect((await check(["08:00", "12:00"], 9000)).unlocked).toBe(true);
    expect((await check(["08:00", "12:00"], 8000)).unlocked).toBe(false);
    expect((await check(["08:00", "08:01"], 9000)).unlocked).toBe(false);
  });
});

describe("checkHalloweenTier", () => {
  it("keeps the best October, never adding two of them up", async () => {
    const prisma = {
      user: { findUnique: vi.fn().mockResolvedValue(SIGNED_UP) },
      episodeWatch: {
        findMany: vi
          .fn()
          .mockResolvedValue([
            { watchedAt: new Date("2025-10-15T00:00:00Z") },
            { watchedAt: new Date("2026-10-15T00:00:00Z") },
            { watchedAt: new Date("2026-10-16T00:00:00Z") },
            { watchedAt: new Date("2026-11-01T00:00:00Z") },
          ]),
      },
      mediaEntry: { findMany: vi.fn().mockResolvedValue([]) },
      movieReplay: { findMany: vi.fn().mockResolvedValue([]) },
    } as unknown as PrismaService;

    await expect(checkHalloweenTier(5)(prisma, "user-1")).resolves.toEqual({
      unlocked: false,
      progress: { current: 2, target: 5 },
    });
  });
});

describe("checkContemporary", () => {
  it("unlocks off a completed movie released the user's own birth year", async () => {
    const prisma = {
      user: {
        findUnique: vi
          .fn()
          .mockResolvedValue({ birthDate: new Date("1995-05-01") }),
      },
      mediaEntry: { findFirst: vi.fn().mockResolvedValue({ id: "e1" }) },
    } as unknown as PrismaService;

    await expect(checkContemporary(prisma, "user-1")).resolves.toEqual({
      unlocked: true,
    });
  });

  it("stays locked when the user has no birth date on file", async () => {
    const prisma = {
      user: { findUnique: vi.fn().mockResolvedValue({ birthDate: null }) },
    } as unknown as PrismaService;

    await expect(checkContemporary(prisma, "user-1")).resolves.toEqual({
      unlocked: false,
    });
  });
});

describe("checkNewYearFinish", () => {
  it("unlocks off a work finished on January 1st, local time", async () => {
    const prisma = {
      user: { findUnique: vi.fn().mockResolvedValue({ timezone: "UTC" }) },
      mediaEntry: {
        findMany: vi
          .fn()
          .mockResolvedValue([
            { finishedAt: new Date("2026-01-01T10:00:00Z") },
          ]),
      },
      gameEntry: { findMany: vi.fn().mockResolvedValue([]) },
      bookEntry: { findMany: vi.fn().mockResolvedValue([]) },
      podcastEntry: { findMany: vi.fn().mockResolvedValue([]) },
      musicEntry: { findMany: vi.fn().mockResolvedValue([]) },
    } as unknown as PrismaService;

    await expect(checkNewYearFinish(prisma, "user-1")).resolves.toEqual({
      unlocked: true,
    });
  });

  it("unlocks off an album first listened on January 1st", async () => {
    const prisma = {
      user: { findUnique: vi.fn().mockResolvedValue({ timezone: "UTC" }) },
      mediaEntry: { findMany: vi.fn().mockResolvedValue([]) },
      gameEntry: { findMany: vi.fn().mockResolvedValue([]) },
      bookEntry: { findMany: vi.fn().mockResolvedValue([]) },
      podcastEntry: { findMany: vi.fn().mockResolvedValue([]) },
      musicEntry: {
        findMany: vi
          .fn()
          .mockResolvedValue([
            { finishedAt: new Date("2026-01-01T10:00:00Z") },
          ]),
      },
    } as unknown as PrismaService;

    await expect(checkNewYearFinish(prisma, "user-1")).resolves.toEqual({
      unlocked: true,
    });
  });
});

describe("checkFirstComment / checkChatterboxTier", () => {
  it("checkFirstComment unlocks off any non-deleted comment", async () => {
    const prisma = {
      comment: { findFirst: vi.fn().mockResolvedValue({ id: "c1" }) },
    } as unknown as PrismaService;
    await expect(checkFirstComment(prisma, "user-1")).resolves.toEqual({
      unlocked: true,
    });
  });

  it("checkChatterboxTier counts non-deleted comments", async () => {
    const count = vi.fn().mockResolvedValue(20);
    const prisma = { comment: { count } } as unknown as PrismaService;
    await expect(checkChatterboxTier(20)(prisma, "user-1")).resolves.toEqual({
      unlocked: true,
      progress: { current: 20, target: 20 },
    });
    expect(count).toHaveBeenCalledWith({
      where: { authorId: "user-1", deletedAt: null },
    });
  });
});

describe("checkCrowdFavorite / checkStandingOvation", () => {
  it("checkCrowdFavorite sums UP votes across all of the user's reviews", async () => {
    const prisma = {
      reviewVote: { count: vi.fn().mockResolvedValue(25) },
    } as unknown as PrismaService;
    await expect(checkCrowdFavorite(prisma, "user-1")).resolves.toEqual({
      unlocked: true,
      progress: { current: 25, target: 20 },
    });
  });

  it("checkStandingOvation looks at the single best-voted review", async () => {
    const prisma = {
      reviewVote: {
        groupBy: vi.fn().mockResolvedValue([
          { reviewId: "r1", _count: { _all: 25 } },
          { reviewId: "r2", _count: { _all: 5 } },
        ]),
      },
    } as unknown as PrismaService;
    await expect(checkStandingOvation(prisma, "user-1")).resolves.toEqual({
      unlocked: true,
      progress: { current: 25, target: 20 },
    });
  });
});

describe("checkFirstList / checkCuratorTier", () => {
  it("checkFirstList requires a non-PRIVATE list", async () => {
    const prisma = {
      list: { findFirst: vi.fn().mockResolvedValue(null) },
    } as unknown as PrismaService;
    await expect(checkFirstList(prisma, "user-1")).resolves.toEqual({
      unlocked: false,
    });
  });

  it("checkCuratorTier counts every list regardless of visibility", async () => {
    const count = vi.fn().mockResolvedValue(3);
    const prisma = { list: { count } } as unknown as PrismaService;
    await expect(checkCuratorTier(3)(prisma, "user-1")).resolves.toEqual({
      unlocked: true,
      progress: { current: 3, target: 3 },
    });
  });
});

describe("checkFollowersTier / checkHasFriends / checkOneSided", () => {
  it("checkFollowersTier counts accepted followers", async () => {
    const count = vi.fn().mockResolvedValue(1);
    const prisma = { follow: { count } } as unknown as PrismaService;
    await expect(checkFollowersTier(1)(prisma, "user-1")).resolves.toEqual({
      unlocked: true,
      progress: { current: 1, target: 1 },
    });
    expect(count).toHaveBeenCalledWith({
      where: { followeeId: "user-1", status: "ACCEPTED" },
    });
  });

  it("checkHasFriends requires a mutual accepted follow", async () => {
    const prisma = {
      follow: {
        findMany: vi
          .fn()
          .mockResolvedValueOnce([{ followeeId: "b" }]) // following
          .mockResolvedValueOnce([{ followerId: "b" }]), // followers
      },
    } as unknown as PrismaService;
    await expect(checkHasFriends(prisma, "user-1")).resolves.toEqual({
      unlocked: true,
    });
  });

  it("checkOneSided requires a followee who doesn't follow back", async () => {
    const prisma = {
      follow: {
        findMany: vi
          .fn()
          .mockResolvedValueOnce([{ followeeId: "b" }]) // following
          .mockResolvedValueOnce([]), // followers
      },
    } as unknown as PrismaService;
    await expect(checkOneSided(prisma, "user-1")).resolves.toEqual({
      unlocked: true,
    });
  });
});

describe("checkLockedDown", () => {
  it("reflects UserMfa.totpEnabled", async () => {
    const prisma = {
      userMfa: { findUnique: vi.fn().mockResolvedValue({ totpEnabled: true }) },
    } as unknown as PrismaService;
    await expect(checkLockedDown(prisma, "user-1")).resolves.toEqual({
      unlocked: true,
    });
  });
});

describe("checkMemberSinceTier", () => {
  it("unlocks once the account is old enough, reports elapsed days as progress", async () => {
    const now = new Date("2026-02-01T00:00:00Z");
    const prisma = {
      user: {
        findUnique: vi
          .fn()
          .mockResolvedValue({ createdAt: new Date("2026-01-01T00:00:00Z") }),
      },
    } as unknown as PrismaService;

    vi.setSystemTime(now);
    await expect(checkMemberSinceTier(30)(prisma, "user-1")).resolves.toEqual({
      unlocked: true,
      progress: { current: 30, target: 30 },
    });
    vi.useRealTimers();
  });
});

describe("checkFreshStart", () => {
  it("unlocks off a successful ImportRun", async () => {
    const prisma = {
      importRun: { findFirst: vi.fn().mockResolvedValue({ id: "run-1" }) },
    } as unknown as PrismaService;
    await expect(checkFreshStart(prisma, "user-1")).resolves.toEqual({
      unlocked: true,
    });
  });
});

describe("checkProfileComplete", () => {
  it("requires both an avatar and a non-empty bio", async () => {
    const prisma = {
      user: {
        findUnique: vi
          .fn()
          .mockResolvedValue({ avatarUpdatedAt: new Date(), bio: "Hello" }),
      },
    } as unknown as PrismaService;
    await expect(checkProfileComplete(prisma, "user-1")).resolves.toEqual({
      unlocked: true,
    });
  });

  it("stays locked with a blank bio", async () => {
    const prisma = {
      user: {
        findUnique: vi
          .fn()
          .mockResolvedValue({ avatarUpdatedAt: new Date(), bio: "   " }),
      },
    } as unknown as PrismaService;
    await expect(checkProfileComplete(prisma, "user-1")).resolves.toEqual({
      unlocked: false,
    });
  });
});

describe("checkPremiereSeance", () => {
  it("unlocks once every step is done", async () => {
    computeOnboardingDoneMap.mockResolvedValue({
      add_title: true,
      mark_complete: true,
      rate: true,
      complete_profile: true,
      import: true,
      create_list: true,
      comment: true,
    });
    const prisma = {
      userOnboarding: {
        findUnique: vi.fn().mockResolvedValue({ skippedSteps: [] }),
      },
    } as unknown as PrismaService;

    await expect(checkPremiereSeance(prisma, "user-1")).resolves.toEqual({
      unlocked: true,
    });
  });

  it("stays locked while a step is neither done nor skipped", async () => {
    computeOnboardingDoneMap.mockResolvedValue({
      add_title: false,
      mark_complete: true,
      rate: true,
      complete_profile: true,
      import: true,
      create_list: true,
      comment: true,
    });
    const prisma = {
      userOnboarding: {
        findUnique: vi.fn().mockResolvedValue({ skippedSteps: [] }),
      },
    } as unknown as PrismaService;

    await expect(checkPremiereSeance(prisma, "user-1")).resolves.toEqual({
      unlocked: false,
    });
  });

  it("counts a skipped step as satisfied", async () => {
    computeOnboardingDoneMap.mockResolvedValue({
      add_title: false,
      mark_complete: true,
      rate: true,
      complete_profile: true,
      import: true,
      create_list: true,
      comment: true,
    });
    const prisma = {
      userOnboarding: {
        findUnique: vi.fn().mockResolvedValue({ skippedSteps: ["add_title"] }),
      },
    } as unknown as PrismaService;

    await expect(checkPremiereSeance(prisma, "user-1")).resolves.toEqual({
      unlocked: true,
    });
  });
});

describe("checkNoFavorites", () => {
  it("unlocks only past 100 tracked titles with zero favorites", async () => {
    const prisma = {
      mediaEntry: {
        count: vi.fn((args?: { where?: { favorite?: boolean } }) =>
          Promise.resolve(args?.where?.favorite ? 0 : 100),
        ),
      },
      gameEntry: { count: vi.fn().mockResolvedValue(0) },
      bookEntry: { count: vi.fn().mockResolvedValue(0) },
      musicEntry: { count: vi.fn().mockResolvedValue(0) },
      podcastEntry: { count: vi.fn().mockResolvedValue(0) },
    } as unknown as PrismaService;

    await expect(checkNoFavorites(prisma, "user-1")).resolves.toEqual({
      unlocked: true,
    });
  });
});

describe("checkFullInventory", () => {
  it("requires every MediaOwnershipStatus value used at least once", async () => {
    const prisma = {
      mediaEntry: {
        findMany: vi
          .fn()
          .mockResolvedValue(
            ["PHYSICAL", "DIGITAL", "STREAMING", "BORROWED"].map(
              (ownershipStatus) => ({ ownershipStatus }),
            ),
          ),
      },
    } as unknown as PrismaService;

    await expect(checkFullInventory(prisma, "user-1")).resolves.toEqual({
      unlocked: true,
      progress: { current: 4, target: 4 },
    });
  });
});

describe("checkGuiltyPleasure", () => {
  it("unlocks off a completed series rated 1-3 by the user", async () => {
    const prisma = {
      mediaEntry: {
        findMany: vi.fn().mockResolvedValue([{ mediaItemId: "m1" }]),
      },
      review: { findFirst: vi.fn().mockResolvedValue({ id: "r1" }) },
    } as unknown as PrismaService;

    await expect(checkGuiltyPleasure(prisma, "user-1")).resolves.toEqual({
      unlocked: true,
    });
  });
});

describe("checkHiddenGem", () => {
  function prismaWith(found: { media?: boolean; game?: boolean }) {
    return {
      mediaEntry: {
        findFirst: vi.fn().mockResolvedValue(found.media ? { id: "e1" } : null),
      },
      gameEntry: {
        findFirst: vi.fn().mockResolvedValue(found.game ? { id: "g1" } : null),
      },
      bookEntry: { findFirst: vi.fn().mockResolvedValue(null) },
    } as unknown as PrismaService;
  }

  it("unlocks off a title tracked by nobody else, in one query per domain", async () => {
    const prisma = prismaWith({ game: true });

    await expect(checkHiddenGem(prisma, "user-1")).resolves.toEqual({
      unlocked: true,
    });
    // The user's entries whose work has no entry from anyone else.
    expect(prisma.mediaEntry.findFirst).toHaveBeenCalledWith({
      where: {
        userId: "user-1",
        mediaItem: { entries: { every: { userId: "user-1" } } },
      },
      select: { id: true },
    });
  });

  it("stays locked while every tracked title is shared with someone", async () => {
    await expect(checkHiddenGem(prismaWith({}), "user-1")).resolves.toEqual({
      unlocked: false,
    });
  });
});

describe("checkFullCircle", () => {
  it("unlocks off a replay of the very first tracked title", async () => {
    const prisma = {
      mediaEntry: {
        findFirst: vi
          .fn()
          .mockResolvedValue({ id: "e1", createdAt: new Date("2026-01-01") }),
      },
      gameEntry: { findFirst: vi.fn().mockResolvedValue(null) },
      bookEntry: { findFirst: vi.fn().mockResolvedValue(null) },
      musicEntry: { findFirst: vi.fn().mockResolvedValue(null) },
      movieReplay: { findFirst: vi.fn().mockResolvedValue({ id: "replay-1" }) },
    } as unknown as PrismaService;

    await expect(checkFullCircle(prisma, "user-1")).resolves.toEqual({
      unlocked: true,
    });
  });

  it("unlocks off a relisten of an album tracked first", async () => {
    const musicRelistenFindFirst = vi.fn().mockResolvedValue({ id: "r1" });
    const prisma = {
      mediaEntry: {
        findFirst: vi
          .fn()
          .mockResolvedValue({ id: "m1", createdAt: new Date("2026-02-01") }),
      },
      gameEntry: { findFirst: vi.fn().mockResolvedValue(null) },
      bookEntry: { findFirst: vi.fn().mockResolvedValue(null) },
      musicEntry: {
        findFirst: vi
          .fn()
          .mockResolvedValue({ id: "a1", createdAt: new Date("2026-01-01") }),
      },
      musicRelisten: { findFirst: musicRelistenFindFirst },
    } as unknown as PrismaService;

    await expect(checkFullCircle(prisma, "user-1")).resolves.toEqual({
      unlocked: true,
    });
    expect(musicRelistenFindFirst).toHaveBeenCalledWith({
      where: { musicEntryId: "a1" },
      select: { id: true },
    });
  });

  it("stays locked while the album tracked first was never relistened", async () => {
    const prisma = {
      mediaEntry: { findFirst: vi.fn().mockResolvedValue(null) },
      gameEntry: { findFirst: vi.fn().mockResolvedValue(null) },
      bookEntry: { findFirst: vi.fn().mockResolvedValue(null) },
      musicEntry: {
        findFirst: vi
          .fn()
          .mockResolvedValue({ id: "a1", createdAt: new Date("2026-01-01") }),
      },
      musicRelisten: { findFirst: vi.fn().mockResolvedValue(null) },
    } as unknown as PrismaService;

    await expect(checkFullCircle(prisma, "user-1")).resolves.toEqual({
      unlocked: false,
    });
  });
});

describe("checkAnniversary", () => {
  it("unlocks off activity on the same month/day as account creation, a later year", async () => {
    const prisma = {
      user: {
        findUnique: vi.fn().mockResolvedValue({
          createdAt: new Date("2025-06-15T00:00:00Z"),
          timezone: "UTC",
        }),
      },
      episodeWatch: {
        findMany: vi
          .fn()
          .mockResolvedValue([{ watchedAt: new Date("2026-06-15T10:00:00Z") }]),
      },
      comment: { findMany: vi.fn().mockResolvedValue([]) },
      review: { findMany: vi.fn().mockResolvedValue([]) },
    } as unknown as PrismaService;

    await expect(checkAnniversary(prisma, "user-1")).resolves.toEqual({
      unlocked: true,
    });
  });
});

describe("checkWelcomeBack", () => {
  it("unlocks off a 182+ day gap between two episode watches", async () => {
    const prisma = {
      user: { findUnique: vi.fn().mockResolvedValue(SIGNED_UP) },
      episodeWatch: {
        findMany: vi
          .fn()
          .mockResolvedValue([
            { watchedAt: new Date("2025-01-01T00:00:00Z") },
            { watchedAt: new Date("2025-08-01T00:00:00Z") },
          ]),
      },
    } as unknown as PrismaService;

    await expect(checkWelcomeBack(prisma, "user-1")).resolves.toEqual({
      unlocked: true,
    });
  });
});

describe("checkPhoenix", () => {
  function prismaWith(rows: {
    readings?: unknown[];
    playthroughs?: unknown[];
    series?: unknown[];
    watches?: unknown[];
  }) {
    return {
      user: { findUnique: vi.fn().mockResolvedValue(SIGNED_UP) },
      bookReading: { findMany: vi.fn().mockResolvedValue(rows.readings ?? []) },
      gamePlaythrough: {
        findMany: vi.fn().mockResolvedValue(rows.playthroughs ?? []),
      },
      mediaEntry: { findMany: vi.fn().mockResolvedValue(rows.series ?? []) },
      episodeWatch: { findMany: vi.fn().mockResolvedValue(rows.watches ?? []) },
    } as unknown as PrismaService;
  }

  it("unlocks off a book finished after a 6-month pause in its sessions", async () => {
    const prisma = prismaWith({
      readings: [
        {
          finishedAt: new Date("2025-09-10T00:00:00Z"),
          sessions: [
            { occurredAt: new Date("2025-01-05T00:00:00Z") },
            { occurredAt: new Date("2025-09-01T00:00:00Z") },
          ],
        },
      ],
    });

    await expect(checkPhoenix(prisma, "user-1")).resolves.toEqual({
      unlocked: true,
    });
  });

  it("counts the finish date itself as the end of the pause", async () => {
    const prisma = prismaWith({
      playthroughs: [
        {
          finishedAt: new Date("2025-12-01T00:00:00Z"),
          sessions: [{ occurredAt: new Date("2025-02-01T00:00:00Z") }],
        },
      ],
    });

    await expect(checkPhoenix(prisma, "user-1")).resolves.toEqual({
      unlocked: true,
    });
  });

  it("stays locked for a pause spread over two different series", async () => {
    // welcome_back's case, not this one: no single work was set aside.
    const prisma = prismaWith({
      series: [{ mediaItemId: "a" }, { mediaItemId: "b" }],
      watches: [
        {
          watchedAt: new Date("2025-01-01T00:00:00Z"),
          episode: { season: { mediaItemId: "a" } },
        },
        {
          watchedAt: new Date("2025-08-01T00:00:00Z"),
          episode: { season: { mediaItemId: "b" } },
        },
      ],
    });

    await expect(checkPhoenix(prisma, "user-1")).resolves.toEqual({
      unlocked: false,
    });
  });

  it("unlocks off a finished series resumed after six months", async () => {
    const prisma = prismaWith({
      series: [{ mediaItemId: "a" }],
      watches: [
        {
          watchedAt: new Date("2025-01-01T00:00:00Z"),
          episode: { season: { mediaItemId: "a" } },
        },
        {
          watchedAt: new Date("2025-08-01T00:00:00Z"),
          episode: { season: { mediaItemId: "a" } },
        },
      ],
    });

    await expect(checkPhoenix(prisma, "user-1")).resolves.toEqual({
      unlocked: true,
    });
  });

  it("ignores imported sessions and anything before sign-up", async () => {
    const prisma = prismaWith({});

    await checkPhoenix(prisma, "user-1");

    const [[query]] = (prisma.bookReading.findMany as Mock).mock.calls;
    expect(query.select.sessions.where).toEqual({
      occurredAt: { gte: SIGNED_UP.createdAt },
      source: { not: "IMPORT" },
    });
    expect(query.where.finishedAt).toEqual({ gte: SIGNED_UP.createdAt });
  });
});

describe("checkDoubleLife", () => {
  it("requires GHOST + at least one review or comment", async () => {
    const prisma = {
      user: {
        findUnique: vi.fn().mockResolvedValue({ profileAccess: "GHOST" }),
      },
      review: { findFirst: vi.fn().mockResolvedValue({ id: "r1" }) },
      comment: { findFirst: vi.fn().mockResolvedValue(null) },
    } as unknown as PrismaService;

    await expect(checkDoubleLife(prisma, "user-1")).resolves.toEqual({
      unlocked: true,
    });
  });

  it("stays locked for a non-GHOST profile even with reviews", async () => {
    const prisma = {
      user: {
        findUnique: vi.fn().mockResolvedValue({ profileAccess: "PUBLIC" }),
      },
    } as unknown as PrismaService;

    await expect(checkDoubleLife(prisma, "user-1")).resolves.toEqual({
      unlocked: false,
    });
  });
});

describe("checkIcebreaker / checkFirstTake (per-target 'first' family)", () => {
  it("checkIcebreaker unlocks when the user's comment is the earliest on some target", async () => {
    const prisma = {
      comment: {
        findMany: vi.fn().mockResolvedValue([{ targetId: "m1" }]),
        findFirst: vi.fn().mockResolvedValue({ authorId: "user-1" }),
      },
    } as unknown as PrismaService;

    await expect(checkIcebreaker(prisma, "user-1")).resolves.toEqual({
      unlocked: true,
    });
  });

  it("checkIcebreaker stays locked when someone else commented first on every target", async () => {
    const prisma = {
      comment: {
        findMany: vi.fn().mockResolvedValue([{ targetId: "m1" }]),
        findFirst: vi.fn().mockResolvedValue({ authorId: "someone-else" }),
      },
    } as unknown as PrismaService;

    await expect(checkIcebreaker(prisma, "user-1")).resolves.toEqual({
      unlocked: false,
    });
  });

  it("checkFirstTake unlocks when the user's review is the earliest on some target", async () => {
    const prisma = {
      review: {
        findMany: vi.fn().mockResolvedValue([{ targetId: "m1" }]),
        findFirst: vi.fn().mockResolvedValue({ userId: "user-1" }),
      },
    } as unknown as PrismaService;

    await expect(checkFirstTake(prisma, "user-1")).resolves.toEqual({
      unlocked: true,
    });
  });
});

describe("checkCuriousCat", () => {
  // Event-granted, not state-derived: the nightly sweep must never unlock it
  // on its own — only markVersionLinkClicked does.
  it("never unlocks on its own", async () => {
    await expect(checkCuriousCat()).resolves.toEqual({ unlocked: false });
  });
});

describe("registry metadata", () => {
  it("gives every entry a family, secrets included", () => {
    const familyless = ACHIEVEMENT_LIST.filter((d) => !d.family).map(
      (d) => d.key,
    );

    expect(familyless).toEqual([]);
  });

  it("declares a tier on exactly the tiered entries", () => {
    const mismatched = ACHIEVEMENT_LIST.filter(
      (d) => Boolean(d.tierOf) !== Boolean(d.tier),
    ).map((d) => d.key);

    expect(mismatched).toEqual([]);
  });

  // The tier is an explicit field precisely so nothing has to parse the key,
  // but the two must still agree — a mismatch would mean a copy/paste slip
  // in the registry.
  it("keeps the declared tier consistent with the key suffix", () => {
    const mismatched = ACHIEVEMENT_LIST.filter(
      (d) => d.tier && !d.key.endsWith(`_${d.tier}`),
    ).map((d) => d.key);

    expect(mismatched).toEqual([]);
  });

  it("keys every entry of ACHIEVEMENTS by its own key", () => {
    const mismatched = Object.entries(ACHIEVEMENTS)
      .filter(([key, definition]) => key !== definition.key)
      .map(([key]) => key);

    expect(mismatched).toEqual([]);
  });
});

describe("hours_played", () => {
  it("counts a finished game's average length when nothing was logged, its own playtime otherwise", async () => {
    const prisma = {
      gameEntry: {
        findMany: vi.fn().mockResolvedValue([
          // Finished, never logged: IGDB's 30h.
          {
            status: "COMPLETED",
            playtimeMinutes: 0,
            gameItem: { timeToBeatNormallyMin: 1800 },
          },
          // Logged more than the average: its own 80h.
          {
            status: "COMPLETED",
            playtimeMinutes: 4800,
            gameItem: { timeToBeatNormallyMin: 1200 },
          },
          // Unfinished: only what was logged, 10h.
          {
            status: "PLAYING",
            playtimeMinutes: 600,
            gameItem: { timeToBeatNormallyMin: 3000 },
          },
        ]),
      },
    } as unknown as PrismaService;

    await expect(
      ACHIEVEMENTS.hours_played_bronze.check(prisma, "user-1", CONTEXT),
    ).resolves.toEqual({
      unlocked: true,
      progress: { current: 120, target: 100 },
    });
  });
});

describe("saga_finisher", () => {
  it("counts the sagas completed here", async () => {
    const prisma = {
      xpEntry: { count: vi.fn().mockResolvedValue(5) },
    } as unknown as PrismaService;

    await expect(
      ACHIEVEMENTS.saga_finisher_silver.check(prisma, "user-1", CONTEXT),
    ).resolves.toEqual({ unlocked: true, progress: { current: 5, target: 5 } });
    expect(prisma.xpEntry.count).toHaveBeenCalledWith({
      where: { userId: "user-1", reason: "SAGA_COMPLETED", revokedAt: null },
    });
  });
});

describe("checkWorthTheWait", () => {
  const prismaWith = (createdAt: string, finishedAt: string) =>
    ({
      user: { findUnique: vi.fn().mockResolvedValue(SIGNED_UP) },
      mediaEntry: {
        findMany: vi.fn().mockResolvedValue([
          {
            createdAt: new Date(createdAt),
            finishedAt: new Date(finishedAt),
          },
        ]),
      },
      gameEntry: { findMany: vi.fn().mockResolvedValue([]) },
      bookEntry: { findMany: vi.fn().mockResolvedValue([]) },
      podcastEntry: { findMany: vi.fn().mockResolvedValue([]) },
      musicEntry: { findMany: vi.fn().mockResolvedValue([]) },
    }) as unknown as PrismaService;

  it("unlocks off an album listened a year or more after it was added", async () => {
    const prisma = {
      user: { findUnique: vi.fn().mockResolvedValue(SIGNED_UP) },
      mediaEntry: { findMany: vi.fn().mockResolvedValue([]) },
      gameEntry: { findMany: vi.fn().mockResolvedValue([]) },
      bookEntry: { findMany: vi.fn().mockResolvedValue([]) },
      podcastEntry: { findMany: vi.fn().mockResolvedValue([]) },
      musicEntry: {
        findMany: vi.fn().mockResolvedValue([
          {
            createdAt: new Date("2024-03-01T00:00:00Z"),
            finishedAt: new Date("2025-03-02T00:00:00Z"),
          },
        ]),
      },
    } as unknown as PrismaService;

    await expect(checkWorthTheWait(prisma, "user-1")).resolves.toEqual({
      unlocked: true,
    });
  });

  it("unlocks off a work finished a year or more after it was added", async () => {
    await expect(
      checkWorthTheWait(
        prismaWith("2024-03-01T00:00:00Z", "2025-03-02T00:00:00Z"),
        "user-1",
      ),
    ).resolves.toEqual({ unlocked: true });
  });

  it("stays locked for one finished within the year", async () => {
    await expect(
      checkWorthTheWait(
        prismaWith("2024-03-01T00:00:00Z", "2024-12-01T00:00:00Z"),
        "user-1",
      ),
    ).resolves.toEqual({ unlocked: false });
  });
});

describe("the loyal trio", () => {
  it("cult_film: one movie watched three times, i.e. two rewatches", async () => {
    const prisma = {
      movieReplay: {
        groupBy: vi.fn().mockResolvedValue([
          { mediaEntryId: "e1", _count: { _all: 1 } },
          { mediaEntryId: "e2", _count: { _all: 2 } },
        ]),
      },
    } as unknown as PrismaService;

    await expect(checkCultFilm(prisma, "user-1")).resolves.toEqual({
      unlocked: true,
    });
  });

  it("bedside_book: one book read three times", async () => {
    const prisma = {
      bookReading: {
        groupBy: vi
          .fn()
          .mockResolvedValue([{ bookEntryId: "e1", _count: { _all: 2 } }]),
      },
    } as unknown as PrismaService;

    await expect(checkBedsideBook(prisma, "user-1")).resolves.toEqual({
      unlocked: false,
    });
  });

  it("comfort_game: one game finished three times", async () => {
    const prisma = {
      gamePlaythrough: {
        groupBy: vi
          .fn()
          .mockResolvedValue([{ gameEntryId: "e1", _count: { _all: 3 } }]),
      },
    } as unknown as PrismaService;

    await expect(checkComfortGame(prisma, "user-1")).resolves.toEqual({
      unlocked: true,
    });
  });

  it("repeat_album: one album listened three times, i.e. two relistens", async () => {
    const groupBy = vi.fn().mockResolvedValue([
      { musicEntryId: "a1", _count: { _all: 1 } },
      { musicEntryId: "a2", _count: { _all: 2 } },
    ]);
    const prisma = { musicRelisten: { groupBy } } as unknown as PrismaService;

    await expect(checkRepeatAlbum(prisma, "user-1")).resolves.toEqual({
      unlocked: true,
    });
    expect(groupBy).toHaveBeenCalledWith({
      by: ["musicEntryId"],
      where: { musicEntry: { userId: "user-1", status: "LISTENED" } },
      _count: { _all: true },
    });
  });
});
