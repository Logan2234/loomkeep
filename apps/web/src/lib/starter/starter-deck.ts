import { m } from "#lib/paraglide/messages.js";
import type { SwipeAction } from "#lib/ui/SwipeDeck.svelte";
import type { StarterDomain } from "@loomkeep/shared/catalog";
import type { StarterCardKind } from "@loomkeep/shared/enums";

/** The starter deck's answers, as the API names them. */
export type StarterAnswer = "SEEN" | "WANT" | "SKIP";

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
  MUSIC: {
    seen: m.starter_seen_music,
    want: m.starter_want_music,
    skip: m.starter_skip_music,
  },
  PODCASTS: {
    seen: m.starter_seen_podcasts,
    want: m.starter_want_podcasts,
    skip: m.starter_skip_podcasts,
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
  MUSIC: {
    SEEN: m.starter_tally_seen_music,
    WANT: m.starter_tally_want_music,
    SKIP: m.starter_tally_skip_music,
  },
  PODCASTS: {
    SEEN: m.starter_tally_seen_podcasts,
    WANT: m.starter_tally_want_podcasts,
    SKIP: m.starter_tally_skip_podcasts,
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
  MUSIC: m.starter_move_to_music,
  PODCASTS: m.starter_move_to_podcasts,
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
  ALBUM: m.music_album,
  PODCAST: m.podcast_kind,
};

/** The pill on a card: film, series, anime, game, book, album or podcast. */
export function kindLabel(kind: StarterCardKind): string {
  return KIND[kind]();
}

/** The frame a lot's cards wear, from the lots of the domain played before. */
export type StarterTier = "bronze" | "silver" | "gold" | "platinum";

const TIERS: [number, StarterTier][] = [
  [20, "platinum"],
  [10, "gold"],
  [5, "silver"],
  [3, "bronze"],
];

/** The frame of lot number `lot` (counted from 1), if it has one yet. */
export function tierOf(lot: number): StarterTier | null {
  return TIERS.find(([from]) => lot >= from)?.[1] ?? null;
}

/** The lot number at which the next frame comes, or null past platinum. */
export function nextTierLot(lot: number): number | null {
  const ahead = TIERS.map(([from]) => from).filter((from) => from > lot);
  return ahead.length ? Math.min(...ahead) : null;
}

const TIER_LABEL: Record<StarterTier, () => string> = {
  bronze: m.starter_tier_bronze,
  silver: m.starter_tier_silver,
  gold: m.starter_tier_gold,
  platinum: m.starter_tier_platinum,
};

/** "Bronze", "Silver", "Gold", "Platinum". */
export function tierLabel(tier: StarterTier): string {
  return TIER_LABEL[tier]();
}

const RANK: Record<StarterDomain, Record<StarterTier, () => string>> = {
  MEDIA: {
    bronze: m.starter_rank_media_bronze,
    silver: m.starter_rank_media_silver,
    gold: m.starter_rank_media_gold,
    platinum: m.starter_rank_media_platinum,
  },
  GAMES: {
    bronze: m.starter_rank_games_bronze,
    silver: m.starter_rank_games_silver,
    gold: m.starter_rank_games_gold,
    platinum: m.starter_rank_games_platinum,
  },
  BOOKS: {
    bronze: m.starter_rank_books_bronze,
    silver: m.starter_rank_books_silver,
    gold: m.starter_rank_books_gold,
    platinum: m.starter_rank_books_platinum,
  },
  MUSIC: {
    bronze: m.starter_rank_music_bronze,
    silver: m.starter_rank_music_silver,
    gold: m.starter_rank_music_gold,
    platinum: m.starter_rank_music_platinum,
  },
  PODCASTS: {
    bronze: m.starter_rank_podcasts_bronze,
    silver: m.starter_rank_podcasts_silver,
    gold: m.starter_rank_podcasts_gold,
    platinum: m.starter_rank_podcasts_platinum,
  },
};

/** The recap's title for a frame: "Regular", "Connoisseur", "Film buff"… */
export function rankLabel(domain: StarterDomain, tier: StarterTier): string {
  return RANK[domain][tier]();
}
