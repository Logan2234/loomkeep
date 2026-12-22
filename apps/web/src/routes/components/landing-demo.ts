import { m } from "#lib/paraglide/messages.js";
import { formatNumber } from "#lib/ui/format.js";

/**
 * Behind the landing's playable demo: what one press does to a work, with the
 * XP the app really gives for it (apps/api/src/gamification/xp-rules.ts).
 */
export const DEMO_XP = {
  episode: 10,
  season: 30,
  sessionDay: 10,
  book: 150,
  game: 350,
  album: 20,
} as const;

export interface DemoWork {
  id: string;
  title: string;
  cover: string;
  square?: boolean;
  /** The poster's own light, cast behind it. */
  light: string;
  /** Presses until it is finished. */
  steps: number;
  progress: (step: number) => string;
  /** 0-100, or null where the app shows no bar. */
  percent: (step: number) => number | null;
  /** The button before press number `step + 1`. */
  action: (step: number) => string;
  /** XP of press number `step + 1`, the day's first session aside. */
  xp: (step: number) => number;
  /** Whether that press logs time spent, which counts once a day. */
  isSession: (step: number) => boolean;
  done: () => string;
}

const episodes = (from: number, total: number, season: number) => ({
  steps: total - from,
  progress: (step: number) =>
    m.landing_demo_episode_progress({ season, count: from + step, total }),
  percent: (step: number) => ((from + step) / total) * 100,
  action: (step: number) =>
    m.landing_demo_episode_action({ episode: from + step + 1 }),
  xp: (step: number) =>
    DEMO_XP.episode + (from + step + 1 === total ? DEMO_XP.season : 0),
  isSession: () => false,
  done: m.landing_demo_season_done,
});

const BOOK = { from: 212, total: 544, pages: 50 };
const bookPage = (step: number) =>
  Math.min(BOOK.total, BOOK.from + step * BOOK.pages);
const BOOK_STEPS = Math.ceil((BOOK.total - BOOK.from) / BOOK.pages);

const GAME = { hours: 14, session: 2, sessions: 3 };

export const DEMO_WORKS: DemoWork[] = [
  {
    id: "severance",
    title: "Severance",
    cover: "https://image.tmdb.org/t/p/w342/xmjW474DJ27bqTYNvS4MvraJgiQ.jpg",
    light: "#79a98f",
    ...episodes(4, 10, 2),
  },
  {
    id: "horde",
    title: "La Horde du Contrevent",
    cover: "https://covers.openlibrary.org/b/id/6670450-M.jpg",
    light: "#a79cc9",
    steps: BOOK_STEPS,
    progress: (step) =>
      m.landing_demo_book_progress({
        page: bookPage(step),
        total: BOOK.total,
      }),
    percent: (step) => (bookPage(step) / BOOK.total) * 100,
    action: (step) =>
      m.landing_demo_book_action({
        count: bookPage(step + 1) - bookPage(step),
      }),
    xp: (step) => (step + 1 === BOOK_STEPS ? DEMO_XP.book : 0),
    isSession: () => true,
    done: m.landing_demo_book_done,
  },
  {
    id: "blue-prince",
    title: "Blue Prince",
    cover: "https://images.igdb.com/igdb/image/upload/t_cover_big/co9mzd.jpg",
    light: "#3d8fd0",
    steps: GAME.sessions + 1,
    progress: (step) =>
      m.landing_demo_game_progress({
        hours: formatNumber(
          GAME.hours + Math.min(step, GAME.sessions) * GAME.session,
        ),
      }),
    percent: () => null,
    action: (step) =>
      step < GAME.sessions
        ? m.landing_demo_game_action({ hours: GAME.session })
        : m.landing_demo_game_finish(),
    xp: (step) => (step < GAME.sessions ? 0 : DEMO_XP.game),
    isSession: (step) => step < GAME.sessions,
    done: m.landing_demo_game_done,
  },
  {
    id: "brat",
    title: "BRAT",
    cover:
      "https://coverartarchive.org/release-group/e0fdb431-0109-420d-8a37-f99eaeb4d671/front-250",
    square: true,
    light: "#8ace00",
    steps: 1,
    progress: (step) =>
      step === 0
        ? m.landing_demo_album_progress()
        : m.landing_demo_album_listened(),
    percent: () => null,
    action: () => m.landing_demo_album_action(),
    xp: () => DEMO_XP.album,
    isSession: () => false,
    done: m.landing_demo_album_done,
  },
  {
    id: "frieren",
    title: "Frieren",
    cover: "https://image.tmdb.org/t/p/w342/dqZENchTd7lp5zht7BdlqM7RBhD.jpg",
    light: "#86cf8c",
    ...episodes(18, 28, 1),
  },
];

/** What the demo's day starts from: 50 XP short of level 8. */
export const DEMO_START = { nextLevel: 8, missingXp: 50, streakDays: 12 };

export function demoGain(
  work: DemoWork,
  step: number,
  sessionToday: boolean,
): number {
  const session = work.isSession(step) && !sessionToday;
  return work.xp(step) + (session ? DEMO_XP.sessionDay : 0);
}
