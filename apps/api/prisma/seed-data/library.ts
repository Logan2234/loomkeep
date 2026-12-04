import { ActivityType } from "@loomkeep/shared/enums";
import {
  BookStatus,
  Domain,
  EntryStatus,
  GameStatus,
  LoanDirection,
  MediaType,
  MusicStatus,
  OwnershipStatus,
  PrismaClient,
  TrackingCycleStatus,
} from "@prisma/client";
import { randomUUID } from "node:crypto";
import type { BookWork, Catalog, GameWork, MediaWork, Work } from "./catalog";
import { daysAgo, minutesAgo, NOW, randomInt } from "./helpers";
import type { Username, Users } from "./users";

interface Options {
  /** Days ago. */
  start?: number;
  /** Days ago: when it was finished or dropped, or last touched. */
  end?: number;
  fav?: boolean;
  notes?: string;
  own?: [OwnershipStatus, string?];
}

type MediaSpec = [
  string,
  EntryStatus,
  (Options & { progress?: number; replays?: number[] })?,
];
type GameSpec = [
  string,
  GameStatus,
  (Options & { minutes?: number; sessions?: number; replay?: number })?,
];
type BookSpec = [
  string,
  BookStatus,
  (Options & { page?: number; sessions?: number; reread?: number })?,
];
type MusicSpec = [string, MusicStatus, Options?];

interface Library {
  media?: MediaSpec[];
  games?: GameSpec[];
  books?: BookSpec[];
  music?: MusicSpec[];
}

const { COMPLETED, WATCHING, PLANNED, DROPPED, UP_TO_DATE } = EntryStatus;
const netflix: Options["own"] = [OwnershipStatus.STREAMING, "Netflix"];
const steam: Options["own"] = [OwnershipStatus.DIGITAL, "Steam"];
const paper: Options["own"] = [OwnershipStatus.PHYSICAL];

const LIBRARIES: Partial<Record<Username, Library>> = {
  logan: {
    media: [
      [
        "inception",
        COMPLETED,
        { end: 320, fav: true, own: netflix, replays: [150, 12] },
      ],
      ["interstellar", PLANNED],
      ["darkKnight", COMPLETED, { end: 290, fav: true }],
      ["batmanBegins", COMPLETED, { end: 297 }],
      ["lotr1", COMPLETED, { end: 96, own: paper }],
      ["lotr2", COMPLETED, { end: 89, own: paper }],
      ["lotr3", COMPLETED, { end: 82, fav: true, own: paper }],
      ["dune1", COMPLETED, { end: 44 }],
      ["dune2", COMPLETED, { end: 37 }],
      ["parasite", COMPLETED, { end: 21 }],
      ["madMax", COMPLETED, { end: 6 }],
      ["getOut", COMPLETED, { end: 34 }],
      ["halloween", COMPLETED, { end: 35 }],
      ["spiderVerse", PLANNED],
      [
        "breakingBad",
        WATCHING,
        { start: 60, end: 1, progress: 0.55, own: netflix },
      ],
      ["severance", UP_TO_DATE, { start: 130, end: 95, fav: true }],
      ["theBear", WATCHING, { start: 25, end: 0, progress: 0.4 }],
      ["chernobyl", COMPLETED, { start: 210, end: 202 }],
      ["dark", COMPLETED, { start: 190, end: 140 }],
      ["airing1", WATCHING, { start: 50, end: 2, progress: 0.9 }],
      ["airing2", UP_TO_DATE, { start: 80, end: 4 }],
      ["frieren", WATCHING, { start: 15, end: 1, progress: 0.3 }],
      ["deathNote", DROPPED, { start: 240, end: 232 }],
      ["squidGame", PLANNED],
    ],
    games: [
      [
        "eldenRing",
        GameStatus.COMPLETED,
        {
          start: 330,
          end: 215,
          fav: true,
          minutes: 6200,
          sessions: 14,
          replay: 130,
          own: steam,
        },
      ],
      [
        "witcher3",
        GameStatus.COMPLETED,
        { start: 200, end: 110, minutes: 5400, sessions: 10, own: steam },
      ],
      [
        "baldursGate",
        GameStatus.PLAYING,
        { start: 40, end: 1, minutes: 2300, sessions: 16, own: steam },
      ],
      ["balatro", GameStatus.PLAYING, { start: 18, end: 0, sessions: 12 }],
      [
        "portal2",
        GameStatus.COMPLETED,
        { start: 76, end: 70, minutes: 560, sessions: 4 },
      ],
      [
        "discoElysium",
        GameStatus.DROPPED,
        { start: 100, end: 85, minutes: 340, sessions: 3 },
      ],
      ["outerWilds", GameStatus.BACKLOG, { own: steam }],
      ["hades", GameStatus.BACKLOG],
    ],
    books: [
      [
        "hailMary",
        BookStatus.READING,
        {
          start: 24,
          end: 1,
          page: 310,
          sessions: 11,
          own: [OwnershipStatus.DIGITAL, "Kindle"],
        },
      ],
      [
        "dune",
        BookStatus.READ,
        { start: 120, end: 55, sessions: 14, fav: true, own: paper },
      ],
      ["fondation", BookStatus.READ, { start: 180, end: 150, sessions: 6 }],
      ["hobbit", BookStatus.READ, { start: 300, end: 270 }],
      ["duneMessiah", BookStatus.TO_READ, { own: paper }],
      ["nameOfTheWind", BookStatus.TO_READ],
    ],
    music: [
      [
        "ram",
        MusicStatus.LISTENED,
        { end: 300, fav: true, own: [OwnershipStatus.STREAMING, "Spotify"] },
      ],
      ["discovery", MusicStatus.LISTENED, { end: 160, fav: true }],
      ["okComputer", MusicStatus.LISTENED, { end: 44, own: paper }],
      ["inRainbows", MusicStatus.LISTENED, { end: 13 }],
      ["kindOfBlue", MusicStatus.TO_LISTEN],
      ["moonSafari", MusicStatus.LISTENED, { end: 3 }],
      ["currents", MusicStatus.TO_LISTEN],
    ],
  },
  "logan-perso": {
    media: [
      ["amelie", COMPLETED, { end: 140 }],
      ["theOffice", WATCHING, { start: 90, end: 8, progress: 0.35 }],
    ],
    books: [["petitPrince", BookStatus.READ, { start: 70, end: 68 }]],
  },
  alice: {
    media: [
      [
        "attackOnTitan",
        COMPLETED,
        { start: 340, end: 270, fav: true, replays: [] },
      ],
      ["inception", COMPLETED, { end: 350 }],
      ["spiritedAway", COMPLETED, { end: 230, fav: true, replays: [28] }],
      ["yourName", COMPLETED, { end: 190, fav: true }],
      ["parasite", COMPLETED, { end: 170 }],
      ["oldboy", COMPLETED, { end: 101 }],
      ["interstellar", COMPLETED, { end: 77 }],
      ["grandBudapest", COMPLETED, { end: 16 }],
      ["amelie", COMPLETED, { end: 4 }],
      ["dune2", PLANNED],
      ["squidGame", COMPLETED, { start: 150, end: 121 }],
      ["frieren", UP_TO_DATE, { start: 45, end: 2, fav: true }],
      ["lastOfUs", WATCHING, { start: 30, end: 3, progress: 0.7 }],
      ["airing3", WATCHING, { start: 20, end: 1, progress: 0.8 }],
      ["cowboyBebop", COMPLETED, { start: 100, end: 62 }],
      ["theBear", DROPPED, { start: 200, end: 195 }],
      ["severance", PLANNED],
    ],
    games: [
      [
        "hades",
        GameStatus.PLAYING,
        { start: 90, end: 2, minutes: 1450, sessions: 15, own: steam },
      ],
      [
        "hollowKnight",
        GameStatus.COMPLETED,
        { start: 260, end: 180, minutes: 2600, sessions: 9, fav: true },
      ],
      [
        "celeste",
        GameStatus.COMPLETED,
        { start: 170, end: 145, minutes: 720, sessions: 6 },
      ],
      [
        "stardew",
        GameStatus.PLAYING,
        { start: 35, end: 0, sessions: 10, own: steam },
      ],
      ["zelda", GameStatus.BACKLOG, { own: paper }],
      ["outerWilds", GameStatus.COMPLETED, { start: 60, end: 48, sessions: 7 }],
    ],
    books: [
      [
        "dune",
        BookStatus.READ,
        { start: 370, end: 350, fav: true, reread: 240, own: paper },
      ],
      [
        "leftHand",
        BookStatus.READ,
        { start: 90, end: 66, sessions: 8, fav: true },
      ],
      ["prideAndPrejudice", BookStatus.READ, { start: 55, end: 33 }],
      [
        "colourOfMagic",
        BookStatus.READING,
        { start: 14, end: 0, page: 140, sessions: 7 },
      ],
      ["monteCristo", BookStatus.DROPPED, { start: 230, end: 200, page: 180 }],
      ["frankenstein", BookStatus.TO_READ],
      ["fahrenheit", BookStatus.TO_READ],
    ],
    music: [
      ["inRainbows", MusicStatus.LISTENED, { end: 80, fav: true }],
      ["blonde", MusicStatus.LISTENED, { end: 26, fav: true }],
      ["dummy", MusicStatus.LISTENED, { end: 7 }],
      ["rumours", MusicStatus.TO_LISTEN],
      ["miseducation", MusicStatus.LISTENED, { end: 1 }],
    ],
  },
  bob: {
    media: [
      [
        "breakingBad",
        DROPPED,
        {
          start: 200,
          end: 190,
          notes: "Trop lent au début, jamais repris.",
        },
      ],
      ["darkKnight", COMPLETED, { end: 100 }],
    ],
    games: [["eldenRing", GameStatus.BACKLOG, { own: paper }]],
  },
  chloe: {
    media: [
      ["interstellar", COMPLETED, { end: 200, fav: true }],
      ["inception", COMPLETED, { end: 90 }],
    ],
    music: [
      ["inRainbows", MusicStatus.TO_LISTEN],
      ["dummy", MusicStatus.LISTENED, { end: 45 }],
    ],
  },
  david: {
    media: [
      ["madMax", COMPLETED, { end: 66 }],
      ["lastOfUs", COMPLETED, { start: 120, end: 90 }],
    ],
    games: [
      [
        "eldenRing",
        GameStatus.COMPLETED,
        { start: 190, end: 130, minutes: 7800, sessions: 6, fav: true },
      ],
      [
        "hollowKnight",
        GameStatus.COMPLETED,
        { start: 120, end: 80, minutes: 3100 },
      ],
      [
        "baldursGate",
        GameStatus.PLAYING,
        { start: 70, end: 2, minutes: 4200, sessions: 8 },
      ],
      ["portal", GameStatus.COMPLETED, { start: 30, end: 29, minutes: 210 }],
      ["witcher2", GameStatus.BACKLOG],
    ],
  },
  emma: {
    media: [
      ["amelie", COMPLETED, { end: 50 }],
      ["yourName", COMPLETED, { end: 20 }],
    ],
    books: [
      ["etranger", BookStatus.READ, { start: 100, end: 95 }],
      ["leftHand", BookStatus.READ, { start: 80, end: 61, fav: true }],
      ["fahrenheit", BookStatus.TO_READ],
      ["nameOfTheWind", BookStatus.READ, { start: 55, end: 18, sessions: 9 }],
      ["monteCristo", BookStatus.READING, { start: 16, end: 1, page: 420 }],
    ],
    music: [
      ["kindOfBlue", MusicStatus.LISTENED, { end: 40, fav: true }],
      ["rumours", MusicStatus.LISTENED, { end: 11 }],
      ["abbeyRoad", MusicStatus.LISTENED, { end: 5 }],
    ],
  },
  farid: {
    media: [
      ["pulpFiction", COMPLETED, { end: 110, fav: true }],
      ["oldboy", COMPLETED, { end: 70 }],
      ["getOut", COMPLETED, { end: 36 }],
      ["halloween", COMPLETED, { end: 35 }],
      ["parasite", COMPLETED, { end: 10, fav: true }],
      ["dark", WATCHING, { start: 28, end: 2, progress: 0.5 }],
    ],
  },
  julie: {
    media: [["theOffice", COMPLETED, { start: 74, end: 12 }]],
    games: [["stardew", GameStatus.PLAYING, { start: 60, end: 3 }]],
    music: [["thriller", MusicStatus.LISTENED, { end: 33 }]],
  },
  hugo: {
    games: [
      ["balatro", GameStatus.PLAYING, { start: 25, end: 1, sessions: 5 }],
      ["celeste", GameStatus.BACKLOG],
    ],
    music: [["darkSide", MusicStatus.LISTENED, { end: 15, fav: true }]],
  },
  ines: {
    media: [["spiritedAway", COMPLETED, { end: 6 }]],
    books: [["petitPrince", BookStatus.READING, { start: 5, page: 40 }]],
  },
};

export interface EpisodeWatchRef {
  id: string;
  userId: string;
  watchedAt: Date;
}

export async function seedLibraries(
  prisma: PrismaClient,
  users: Users,
  catalog: Catalog,
): Promise<void> {
  for (const [username, library] of Object.entries(LIBRARIES)) {
    const userId = users[username as Username].id;

    for (const spec of library.media ?? []) {
      await addMedia(prisma, userId, catalog.media[spec[0]], spec);
    }

    for (const spec of library.games ?? []) {
      await addGame(prisma, userId, catalog.games[spec[0]], spec);
    }

    for (const spec of library.books ?? []) {
      await addBook(prisma, userId, catalog.books[spec[0]], spec);
    }

    for (const spec of library.music ?? []) {
      await addMusic(prisma, userId, catalog.albums[spec[0]], spec);
    }
  }

  await prisma.readingGoal.createMany({
    data: [
      { userId: users.alice.id, year: NOW.getUTCFullYear(), target: 24 },
      { userId: users.logan.id, year: NOW.getUTCFullYear(), target: 12 },
      { userId: users.emma.id, year: NOW.getUTCFullYear(), target: 30 },
      { userId: users.alice.id, year: NOW.getUTCFullYear() - 1, target: 12 },
    ],
  });

  await seedExtras(prisma, users, catalog);
}

function common(options: Options) {
  const createdAt = daysAgo(options.start ?? options.end ?? 20, 12);

  return {
    favorite: options.fav ?? false,
    notes: options.notes,
    ownershipStatus: options.own?.[0],
    ownershipSource: options.own?.[1],
    createdAt,
    startedAt: options.start === undefined ? null : daysAgo(options.start),
  };
}

async function logActivity(
  prisma: PrismaClient,
  userId: string,
  work: Work,
  status: string,
  options: Options,
): Promise<void> {
  const finished = ["COMPLETED", "READ", "LISTENED", "UP_TO_DATE"].includes(
    status,
  );
  const started = ["WATCHING", "PLAYING", "READING"].includes(status);
  const type = finished
    ? ActivityType.FINISHED
    : started
      ? ActivityType.STARTED
      : status === "DROPPED"
        ? ActivityType.DROPPED
        : ActivityType.ADDED;

  await prisma.activityEvent.create({
    data: {
      userId,
      type,
      domain: work.domain,
      targetType: work.targetType,
      targetId: work.id,
      homeFeed: finished || started,
      title: work.title,
      imageUrl: work.imageUrl,
      href: work.href,
      createdAt: daysAgo(
        (started ? options.start : options.end) ?? options.start ?? 20,
      ),
    },
  });
}

async function addMedia(
  prisma: PrismaClient,
  userId: string,
  work: MediaWork,
  [, status, options = {}]: MediaSpec,
): Promise<void> {
  const isMovie = work.type === MediaType.MOVIE;
  const done = status === COMPLETED;

  await prisma.mediaEntry.create({
    data: {
      ...common(options),
      userId,
      mediaItemId: work.id,
      status,
      finishedAt: done ? daysAgo(options.end ?? 30, 22) : null,
      replays: {
        create: (options.replays ?? []).map((days) => ({
          finishedAt: daysAgo(days, 22),
        })),
      },
    },
  });
  await logActivity(prisma, userId, work, status, options);

  if (isMovie || status === PLANNED) return;

  const aired = work.seasons
    .flatMap((season) => season.episodes)
    .filter((episode) => episode.airDate && episode.airDate <= NOW);
  const count = {
    [COMPLETED]: aired.length,
    [UP_TO_DATE]: aired.length,
    [WATCHING]: Math.round(aired.length * (options.progress ?? 0.5)),
    [DROPPED]: Math.min(3, aired.length),
    [PLANNED]: 0,
  }[status];
  const start = daysAgo(options.start ?? 60).getTime();
  const end = daysAgo(options.end ?? 1, 21).getTime();

  await prisma.episodeWatch.createMany({
    data: aired.slice(0, count).map((episode, index) => {
      const planned = start + ((end - start) * (index + 1)) / count;
      // Never before the episode aired, never in the future.
      const aired = episode.airDate!.getTime() + 20 * 60 * 60 * 1000;
      return {
        id: randomUUID(),
        userId,
        episodeId: episode.id,
        watchedAt: new Date(
          Math.min(Math.max(planned, aired), NOW.getTime() - 60_000),
        ),
      };
    }),
  });
}

/** Session dates, oldest first, the last one on `end`. */
function sessionDates(count: number, start: number, end: number): Date[] {
  return Array.from({ length: count }, (_, i) => {
    const days = Math.round(
      count === 1 ? end : start - ((start - end) * i) / (count - 1),
    );
    return days === 0 ? minutesAgo(90) : daysAgo(days, 18 + (i % 4), i % 50);
  });
}

async function addGame(
  prisma: PrismaClient,
  userId: string,
  work: GameWork,
  [, status, options = {}]: GameSpec,
): Promise<void> {
  const done = status === GameStatus.COMPLETED;
  const sessions = sessionDates(
    options.sessions ?? 0,
    options.start ?? 30,
    options.end ?? 1,
  ).map((occurredAt) => ({
    occurredAt,
    createdAt: occurredAt,
    durationMinutes: randomInt(25, 170),
  }));
  const tracked = sessions.reduce((sum, s) => sum + s.durationMinutes, 0);
  const platform =
    work.platforms.find((name) => name.startsWith("PC")) ?? work.platforms[0];

  const entry = await prisma.gameEntry.create({
    data: {
      ...common(options),
      userId,
      gameItemId: work.id,
      status,
      platform: status === GameStatus.BACKLOG ? null : platform,
      playtimeMinutes: Math.max(options.minutes ?? 0, tracked),
      trackedPlaytimeMinutes: tracked,
      finishedAt: done ? daysAgo(options.end ?? 30) : null,
    },
  });
  await logActivity(prisma, userId, work, status, options);

  if (status === GameStatus.BACKLOG) return;

  const playthrough = await prisma.gamePlaythrough.create({
    data: {
      gameEntryId: entry.id,
      number: 1,
      status: done
        ? TrackingCycleStatus.COMPLETED
        : status === GameStatus.DROPPED
          ? TrackingCycleStatus.DROPPED
          : TrackingCycleStatus.ACTIVE,
      startedAt: entry.startedAt,
      finishedAt: entry.finishedAt,
      trackedMinutes: tracked,
    },
  });
  await prisma.gameSession.createMany({
    data: sessions.map((session) => ({
      ...session,
      gameEntryId: entry.id,
      playthroughId: playthrough.id,
    })),
  });

  if (options.replay !== undefined) {
    await prisma.gamePlaythrough.create({
      data: {
        gameEntryId: entry.id,
        number: 2,
        status: TrackingCycleStatus.COMPLETED,
        finishedAt: daysAgo(options.replay),
      },
    });
  }
}

async function addBook(
  prisma: PrismaClient,
  userId: string,
  work: BookWork,
  [, status, options = {}]: BookSpec,
): Promise<void> {
  const done = status === BookStatus.READ;
  const currentPage = done
    ? work.pageCount
    : Math.min(options.page ?? 0, work.pageCount - 1);
  const dates = sessionDates(
    options.sessions ?? 0,
    options.start ?? 30,
    options.end ?? 1,
  );
  const sessions = dates.map((occurredAt, i) => {
    const startPage = Math.round((currentPage * i) / dates.length);
    const endPage = Math.round((currentPage * (i + 1)) / dates.length);
    return {
      occurredAt,
      createdAt: occurredAt,
      startPage,
      endPage,
      pagesRead: endPage - startPage,
      durationMinutes: Math.max(10, Math.round((endPage - startPage) * 1.4)),
    };
  });
  const tracked = sessions.reduce((sum, s) => sum + s.durationMinutes, 0);

  const entry = await prisma.bookEntry.create({
    data: {
      ...common(options),
      userId,
      bookItemId: work.id,
      status,
      currentPage,
      referencePageCount: work.pageCount,
      trackedReadingMinutes: tracked,
      finishedAt: done ? daysAgo(options.end ?? 30) : null,
    },
  });
  await logActivity(prisma, userId, work, status, options);

  if (status === BookStatus.TO_READ) return;

  const reading = await prisma.bookReading.create({
    data: {
      bookEntryId: entry.id,
      number: 1,
      status: done
        ? TrackingCycleStatus.COMPLETED
        : status === BookStatus.DROPPED
          ? TrackingCycleStatus.DROPPED
          : TrackingCycleStatus.ACTIVE,
      referencePageCount: work.pageCount,
      currentPage,
      trackedMinutes: tracked,
      pagesRead: sessions.reduce((sum, s) => sum + s.pagesRead, 0),
      startedAt: entry.startedAt,
      finishedAt: entry.finishedAt,
    },
  });
  await prisma.bookSession.createMany({
    data: sessions.map((session) => ({
      ...session,
      bookEntryId: entry.id,
      readingId: reading.id,
    })),
  });

  if (options.reread !== undefined) {
    await prisma.bookReading.create({
      data: {
        bookEntryId: entry.id,
        number: 2,
        status: TrackingCycleStatus.COMPLETED,
        referencePageCount: work.pageCount,
        currentPage: work.pageCount,
        finishedAt: daysAgo(options.reread),
      },
    });
  }
}

async function addMusic(
  prisma: PrismaClient,
  userId: string,
  work: Work,
  [, status, options = {}]: MusicSpec,
): Promise<void> {
  await prisma.musicEntry.create({
    data: {
      ...common(options),
      userId,
      musicItemId: work.id,
      status,
      finishedAt:
        status === MusicStatus.LISTENED ? daysAgo(options.end ?? 10) : null,
    },
  });
  await logActivity(prisma, userId, work, status, options);
}

/** Loans, saved views and a paused timer: they hang off library entries. */
async function seedExtras(
  prisma: PrismaClient,
  users: Users,
  catalog: Catalog,
): Promise<void> {
  const userId = users.logan.id;
  const [dune, messiah, outerWilds, okComputer, lotr, baldursGate] =
    await Promise.all([
      prisma.bookEntry.findFirstOrThrow({
        where: { userId, bookItemId: catalog.books.dune.id },
      }),
      prisma.bookEntry.findFirstOrThrow({
        where: { userId, bookItemId: catalog.books.duneMessiah.id },
      }),
      prisma.gameEntry.findFirstOrThrow({
        where: { userId, gameItemId: catalog.games.outerWilds.id },
      }),
      prisma.musicEntry.findFirstOrThrow({
        where: { userId, musicItemId: catalog.albums.okComputer.id },
      }),
      prisma.mediaEntry.findFirstOrThrow({
        where: { userId, mediaItemId: catalog.media.lotr1.id },
      }),
      prisma.gameEntry.findFirstOrThrow({
        where: { userId, gameItemId: catalog.games.baldursGate.id },
      }),
    ]);

  await prisma.loan.createMany({
    data: [
      {
        bookEntryId: dune.id,
        direction: LoanDirection.LENT,
        person: "Julie",
        since: daysAgo(30),
      },
      {
        gameEntryId: outerWilds.id,
        direction: LoanDirection.BORROWED,
        person: "David",
        since: daysAgo(12),
      },
      {
        mediaEntryId: lotr.id,
        direction: LoanDirection.LENT,
        person: "Emma",
        since: daysAgo(80),
        returnedAt: daysAgo(50),
      },
      {
        musicEntryId: okComputer.id,
        direction: LoanDirection.LENT,
        person: "Hugo",
        since: daysAgo(8),
      },
      {
        bookEntryId: messiah.id,
        direction: LoanDirection.BORROWED,
        since: daysAgo(3),
      },
    ],
  });

  await prisma.savedView.createMany({
    data: [
      {
        userId,
        name: "Séries en cours",
        domain: Domain.MEDIA,
        filters: { statuses: ["WATCHING"], types: ["SERIES", "ANIME"] },
      },
      {
        userId,
        name: "Backlog jeux",
        domain: Domain.GAMES,
        filters: { statuses: ["BACKLOG"] },
      },
      {
        userId,
        name: "Livres favoris",
        domain: Domain.BOOKS,
        filters: { favorite: true },
      },
      {
        userId: users.alice.id,
        name: "Coups de cœur",
        domain: Domain.MEDIA,
        filters: { favorite: true },
      },
    ],
  });

  // Paused: a running one would show weeks of play a few weeks later.
  await prisma.sessionTimer.create({
    data: {
      userId,
      domain: Domain.GAMES,
      gameEntryId: baldursGate.id,
      startedAt: minutesAgo(40),
      pausedAt: minutesAgo(5),
      accumulatedSeconds: 35 * 60,
    },
  });
}
