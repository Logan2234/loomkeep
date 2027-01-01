import type {
  WorkFriendsDto,
  WorkProgressDto,
} from "#lib/api/generated/contracts.js";
import {
  BOOK_STATUS_META,
  GAME_STATUS_META,
  MEDIA_STATUS_META,
  MUSIC_STATUS_META,
  PODCAST_STATUS_META,
} from "#lib/constants/status-labels.js";
import { STATUS_LOOKS, type StatusTone } from "#lib/constants/status-looks.js";
import { m } from "#lib/paraglide/messages.js";
import { formatHours, formatRating, formatRuntime } from "#lib/ui/format.js";
import { episodeLabel } from "#lib/work/episode-label.js";
import type { WorkDomain } from "@loomkeep/shared/catalog";

const LABELS: Record<WorkDomain, Record<string, { label: string }>> = {
  MEDIA: MEDIA_STATUS_META,
  BOOKS: BOOK_STATUS_META,
  GAMES: GAME_STATUS_META,
  MUSIC: MUSIC_STATUS_META,
  PODCASTS: PODCAST_STATUS_META,
};

const toneOf = (domain: WorkDomain, p: WorkProgressDto): StatusTone =>
  STATUS_LOOKS[domain][p.status]?.tone ?? "idle";

/**
 * How far someone got, in the work's own terms — an episode, a page, hours
 * played — or else their status.
 */
export function progressLabel(domain: WorkDomain, p: WorkProgressDto): string {
  if (toneOf(domain, p) === "active") {
    if (p.season && p.episode) return episodeLabel(p.season, p.episode);
    if (p.page) return m.work_friends_page({ page: p.page });
    if (p.playtimeMinutes) return formatHours(p.playtimeMinutes);
  }

  return LABELS[domain][p.status]?.label ?? p.status;
}

/** How the reel lays the friends out: on the episodes, the pages, or by status. */
export function reelMode(data: WorkFriendsDto): "episodes" | "pages" | "lanes" {
  if (data.seasons.length > 0) return "episodes";
  return [data.me, ...data.friends].some((p) => p?.pageCount)
    ? "pages"
    : "lanes";
}

/** Where someone stands along the work, 0 to 1, when it has a progression. */
export function positionOf(
  domain: WorkDomain,
  data: WorkFriendsDto,
  p: WorkProgressDto | null,
): number | null {
  if (!p) return null;

  if (data.seasons.length > 0) {
    if (!p.season || !p.episode) return null;
    const total = data.seasons.reduce((sum, n) => sum + n, 0);
    const before = data.seasons
      .slice(0, p.season - 1)
      .reduce((sum, n) => sum + n, 0);
    return total ? Math.min(1, (before + p.episode) / total) : null;
  }

  if (!p.pageCount) return null;
  if (toneOf(domain, p) === "done") return 1;
  return p.page ? Math.min(1, p.page / p.pageCount) : null;
}

/** The same, someone who finished being at the very end. */
export function reachOf(
  domain: WorkDomain,
  data: WorkFriendsDto,
  p: WorkProgressDto | null,
): number | null {
  if (p && toneOf(domain, p) === "done") return 1;
  return positionOf(domain, data, p);
}

/** Where someone is, in words: "Season 3, episode 2", or their status. */
export function placeLabel(domain: WorkDomain, p: WorkProgressDto): string {
  if (toneOf(domain, p) !== "active") return progressLabel(domain, p);
  if (p.season && p.episode)
    return m.media_episode_place({ season: p.season, episode: p.episode });
  if (p.page) return m.work_friend_page_at({ page: p.page });
  return progressLabel(domain, p);
}

export interface ReelPerson extends WorkProgressDto {
  key: string;
  name: string;
  username: string;
  avatarUrl: string | null;
  rating: number | null;
  me: boolean;
  reach: number | null;
}

const TONE_RANK: Record<StatusTone, number> = {
  done: 0,
  active: 1,
  paused: 2,
  idle: 3,
  dropped: 4,
};

/** Everyone on a work, the viewer included: the furthest first. */
export function reelPeople(
  domain: WorkDomain,
  data: WorkFriendsDto,
  viewer: { name: string; username: string; avatarUrl: string | null },
): ReelPerson[] {
  const me: ReelPerson[] = data.me
    ? [
        {
          ...data.me,
          ...viewer,
          key: "me",
          rating: null,
          me: true,
          reach: reachOf(domain, data, data.me),
        },
      ]
    : [];
  const friends = data.friends.map((f): ReelPerson => ({
    ...f,
    key: f.user.id,
    name: f.user.displayName,
    username: f.user.username,
    avatarUrl: f.user.avatarUrl,
    me: false,
    reach: reachOf(domain, data, f),
  }));

  return [...me, ...friends].sort(
    (a, b) =>
      (b.reach ?? -1) - (a.reach ?? -1) ||
      TONE_RANK[toneOf(domain, a)] - TONE_RANK[toneOf(domain, b)] ||
      (b.playtimeMinutes ?? 0) - (a.playtimeMinutes ?? 0),
  );
}

/** Faces closer than this share of the reel would hide each other. */
const CROWDED = 0.05;
const PIN_STEP_PX = 16;

/** How far to push each face aside, in pixels, so that neighbours all show. */
export function pinOffsets(reaches: number[]): number[] {
  return reaches.map((reach, i) => {
    const before = reaches
      .slice(0, i)
      .filter((other) => Math.abs(other - reach) < CROWDED).length;
    // Toward the start, where there is always room: the end stops the reel.
    return before === 0 ? 0 : -before * PIN_STEP_PX;
  });
}

/** Whether a friend got further than the viewer: who could spoil it. */
export function isAhead(
  domain: WorkDomain,
  data: WorkFriendsDto,
  friend: WorkProgressDto,
): boolean {
  const mine = data.me ? toneOf(domain, data.me) : null;
  if (mine === "done") return false;
  if (toneOf(domain, friend) === "done") return true;

  const theirs = positionOf(domain, data, friend);
  return theirs !== null && theirs > (positionOf(domain, data, data.me) ?? 0);
}

export interface Lane<T> {
  tone: StatusTone;
  title: string;
  people: T[];
}

const LANE_ORDER: StatusTone[] = ["idle", "active", "done"];

/**
 * The friends by status, for a work without a progression: to do, under way,
 * done — dropped ones with the done and paused ones with those under way, said
 * so in the column's title.
 */
export function lanes<T extends WorkProgressDto>(
  domain: WorkDomain,
  people: T[],
): Lane<T>[] {
  const tone = (p: T) => {
    const t = toneOf(domain, p);
    if (t === "dropped") return "done";
    return t === "paused" ? "active" : t;
  };

  const statusOf = (t: StatusTone) =>
    // The last of a tone is the one that reads best: "Terminé" over "À jour".
    Object.entries(STATUS_LOOKS[domain])
      .filter(([, l]) => l.tone === t)
      .at(-1)?.[0];

  return LANE_ORDER.map((t) => {
    const inLane = people.filter((p) => tone(p) === t);
    const dropped = inLane.some((p) => toneOf(domain, p) === "dropped");
    const titles = [statusOf(t), dropped ? statusOf("dropped") : undefined]
      .filter((s): s is string => !!s)
      .map((s) => LABELS[domain][s].label);
    return { tone: t, title: titles.join(" · "), people: inLane };
  }).filter((lane) => lane.people.length > 0);
}

const DID: Record<WorkDomain, Partial<Record<StatusTone, () => string>>> = {
  MEDIA: {
    done: m.work_friends_did_media_done,
    active: m.work_friends_did_media_active,
    idle: m.work_friends_did_media_idle,
    dropped: m.work_friends_did_media_dropped,
  },
  BOOKS: {
    done: m.work_friends_did_books_done,
    active: m.work_friends_did_books_active,
    paused: m.work_friends_did_books_paused,
    idle: m.work_friends_did_books_idle,
    dropped: m.work_friends_did_books_dropped,
  },
  GAMES: {
    done: m.work_friends_did_games_done,
    active: m.work_friends_did_games_active,
    paused: m.work_friends_did_games_paused,
    idle: m.work_friends_did_games_idle,
    dropped: m.work_friends_did_games_dropped,
  },
  MUSIC: {
    done: m.work_friends_did_music_done,
    active: m.work_friends_did_music_active,
    idle: m.work_friends_did_music_idle,
    dropped: m.work_friends_did_music_dropped,
  },
  PODCASTS: {
    done: m.work_friends_did_games_done,
    active: m.work_friends_did_podcasts_active,
    idle: m.work_friends_did_podcasts_idle,
    dropped: m.work_friends_did_podcasts_dropped,
  },
};

/** What someone did with the work, said after their name: "l'a terminé". */
export function didLabel(domain: WorkDomain, p: WorkProgressDto): string {
  return DID[domain][toneOf(domain, p)]?.() ?? progressLabel(domain, p);
}

/** "Léa", "Léa et Max", "Léa, Max et 3 autres": the folded line's names. */
export function namesLabel(names: string[]): string {
  const [first, second] = names;
  if (names.length === 1) return first;
  if (names.length === 2) return m.work_friends_names_two({ first, second });
  return names.length === 3
    ? m.work_friends_names_more_one({ first, second })
    : m.work_friends_names_more_many({
        first,
        second,
        count: names.length - 2,
      });
}

export interface ToneCount {
  tone: StatusTone;
  label: string;
  icon: (typeof STATUS_LOOKS)[WorkDomain][string]["icon"];
  count: number;
}

/** How many friends per status, done first: the folded line's counters. */
export function toneCounts(
  domain: WorkDomain,
  people: WorkProgressDto[],
): ToneCount[] {
  return (["done", "active", "idle", "dropped"] as const).flatMap((tone) => {
    const status = Object.entries(STATUS_LOOKS[domain])
      .filter(([, l]) => l.tone === tone)
      .at(-1);
    const count = people.filter((p) => toneOf(domain, p) === tone).length;
    return status && count > 0
      ? [
          {
            tone,
            label: LABELS[domain][status[0]].label,
            icon: status[1].icon,
            count,
          },
        ]
      : [];
  });
}

/**
 * The friends' average rating and how many ratings it rests on, or null when
 * none of them published a rating the viewer may read.
 */
export function friendsRating(
  friends: { rating: number | null }[],
): { average: number; count: number } | null {
  const ratings = friends.flatMap((f) => (f.rating === null ? [] : [f.rating]));
  if (ratings.length === 0) return null;
  return {
    average: ratings.reduce((sum, r) => sum + r, 0) / ratings.length,
    count: ratings.length,
  };
}

/** How far someone got, in the unit the work is counted in. */
function amountOf(data: WorkFriendsDto, p: WorkProgressDto): number | null {
  if (p.season && p.episode && data.seasons.length > 0) {
    return (
      data.seasons.slice(0, p.season - 1).reduce((sum, n) => sum + n, 0) +
      p.episode
    );
  }

  return p.page ?? p.playtimeMinutes ?? null;
}

const amountLabel = (
  data: WorkFriendsDto,
  p: WorkProgressDto,
  amount: number,
): string => {
  if (data.seasons.length > 0) {
    return amount === 1
      ? m.media_episode_count_one({ count: amount })
      : m.media_season_episode_count({ count: amount });
  }

  if (p.page) {
    return amount === 1
      ? m.work_friend_page_one()
      : m.work_friends_pages({ count: amount });
  }

  return formatRuntime(amount);
};

/**
 * One friend in a sentence, measured against the viewer: "4 episodes, you are
 * 14 episodes ahead". A finished work says its rating instead.
 */
export function friendLine(
  domain: WorkDomain,
  data: WorkFriendsDto,
  friend: WorkFriendsDto["friends"][number],
): string {
  const theirs = amountOf(data, friend);

  if (toneOf(domain, friend) !== "active" || theirs === null) {
    return joinSentence(
      progressLabel(domain, friend),
      friend.rating === null
        ? null
        : m.work_friend_rating({ rating: formatRating(friend.rating) }),
    );
  }

  const mine =
    data.me && toneOf(domain, data.me) === "active"
      ? amountOf(data, data.me)
      : null;
  const lead = mine === null ? null : mine - theirs;
  return joinSentence(
    friend.page
      ? m.work_friend_page_at({ page: friend.page })
      : amountLabel(data, friend, theirs),
    lead === null
      ? null
      : lead === 0
        ? m.work_friend_same()
        : (lead > 0 ? m.work_friend_lead_you : m.work_friend_lead_them)({
            amount: amountLabel(data, friend, Math.abs(lead)),
          }),
  );
}

const joinSentence = (...parts: (string | null)[]) =>
  parts.filter(Boolean).join(", ");
