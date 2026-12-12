import type { StarterDomain } from "#lib/api/starter.js";
import { m } from "#lib/paraglide/messages.js";
import type { SwipeAction } from "#lib/ui/SwipeDeck.svelte";
import type { StarterCardKind } from "@loomkeep/shared/enums";

/** The starter deck's answers, as the API names them. */
export type StarterAnswer = "SEEN" | "WANT" | "SKIP";

export const STARTER_DOMAINS: StarterDomain[] = ["MEDIA", "GAMES", "BOOKS"];

const WORDS: Record<
  StarterDomain,
  { seen: () => string; want: () => string; skip: () => string }
> = {
  MEDIA: {
    seen: m.starter_seen_media,
    want: m.starter_want_media,
    skip: m.starter_skip_media,
  },
  GAMES: {
    seen: m.starter_seen_games,
    want: m.starter_want_games,
    skip: m.starter_skip_games,
  },
  BOOKS: {
    seen: m.starter_seen_books,
    want: m.starter_want_books,
    skip: m.starter_skip_books,
  },
};

/** A domain's three throws: seen to the right, to watch up, not seen left. */
export function starterActions(domain: StarterDomain): SwipeAction[] {
  const words = WORDS[domain];
  return [
    {
      id: "SEEN",
      direction: "right",
      label: words.seen(),
      stamp: words.seen(),
      icon: "check",
      tone: "success",
      holdLabel: m.starter_hold_favorite(),
      holdStamp: m.starter_favorite_stamp(),
      holdIcon: "star",
    },
    {
      id: "WANT",
      direction: "up",
      label: words.want(),
      stamp: words.want(),
      icon: "hourglass",
      tone: "accent",
    },
    {
      id: "SKIP",
      direction: "left",
      label: words.skip(),
      stamp: words.skip(),
      icon: "x",
      tone: "dim",
    },
  ];
}

const TALLY: Record<StarterDomain, Record<StarterAnswer, () => string>> = {
  MEDIA: {
    SEEN: m.starter_tally_seen_media,
    WANT: m.starter_tally_want_media,
    SKIP: m.starter_tally_skip_media,
  },
  GAMES: {
    SEEN: m.starter_tally_seen_games,
    WANT: m.starter_tally_want_games,
    SKIP: m.starter_tally_skip_games,
  },
  BOOKS: {
    SEEN: m.starter_tally_seen_books,
    WANT: m.starter_tally_want_books,
    SKIP: m.starter_tally_skip_books,
  },
};

/** The word under a count of the lot's recap: "seen", "to play"… */
export function tallyLabel(domain: StarterDomain, answer: StarterAnswer) {
  return TALLY[domain][answer]();
}

const MOVE_TO: Record<StarterDomain, () => string> = {
  MEDIA: m.starter_move_to_media,
  GAMES: m.starter_move_to_games,
  BOOKS: m.starter_move_to_books,
};

/**
 * The domain after `domain` among the user's, round the list, or null when
 * the user has only this one.
 */
export function nextDomain(
  domain: StarterDomain,
  domains: StarterDomain[],
): StarterDomain | null {
  if (domains.length < 2) return null;
  return domains[(domains.indexOf(domain) + 1) % domains.length];
}

const ANOTHER: Record<StarterDomain, () => string> = {
  MEDIA: m.starter_another_media,
  GAMES: m.starter_another_games,
  BOOKS: m.starter_another_books,
};

/** "Another batch of games": the recap's main button. */
export function anotherLabel(domain: StarterDomain): string {
  return ANOTHER[domain]();
}

/** "Move on to games": the recap's button to the next domain. */
export function moveToLabel(domain: StarterDomain): string {
  return MOVE_TO[domain]();
}

const KIND: Record<StarterCardKind, () => string> = {
  MOVIE: m.media_movie,
  SERIES: m.media_series,
  ANIME: m.media_anime_label,
  GAME: m.common_game,
  BOOK: m.common_book,
};

/** The pill on a card: film, series, anime, game or book. */
export function kindLabel(kind: StarterCardKind): string {
  return KIND[kind]();
}

/** One more answer of a kind in the lot's tally. */
export function tallied(
  tally: Record<StarterAnswer, number>,
  answer: StarterAnswer,
  by: 1 | -1,
): Record<StarterAnswer, number> {
  return { ...tally, [answer]: Math.max(0, tally[answer] + by) };
}
