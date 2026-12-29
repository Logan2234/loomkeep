import type {
  MediaDetailSeasonDto,
  PileSummaryDto,
} from "#lib/api/generated/contracts.js";
import { m } from "#lib/paraglide/messages.js";
import { formatHours, formatNumber, hoursParts } from "#lib/ui/format.js";
import { type StatsDomain } from "@loomkeep/shared/contracts";
import { Domain, type MediaType } from "@loomkeep/shared/enums";
import { episodesTimeLeft } from "@loomkeep/shared/rules";

// "~" marks an estimate: an IGDB average, a video length that fell back to the
// per-type default, an episode counted at its podcast's average.
const approx = (pile: PileSummaryDto) => (pile.estimated ? "~" : "");

const PHRASE: Record<StatsDomain, (amount: string) => string> = {
  [Domain.MEDIA]: (amount) => m.pile_to_watch({ amount }),
  [Domain.GAMES]: (amount) => m.pile_to_play({ amount }),
  [Domain.BOOKS]: (amount) => m.pile_to_read({ amount }),
  [Domain.MUSIC]: (amount) => m.pile_to_listen({ amount }),
  [Domain.PODCASTS]: (amount) => m.pile_to_listen({ amount }),
};

const TILE_LABEL: Record<StatsDomain, () => string> = {
  [Domain.MEDIA]: () => m.media_status_planned(),
  [Domain.GAMES]: () => m.game_status_backlog(),
  [Domain.BOOKS]: () => m.book_status_to_read(),
  [Domain.MUSIC]: () => m.pile_tile_to_listen(),
  [Domain.PODCASTS]: () => m.pile_tile_to_listen(),
};

// Video has none: a title with no length counts at a per-type default.
const COVERAGE: Partial<Record<StatsDomain, (pct: number) => string>> = {
  [Domain.GAMES]: (pct) => m.pile_coverage_games({ pct }),
  [Domain.BOOKS]: (pct) => m.pile_coverage_books({ pct }),
  [Domain.MUSIC]: (pct) => m.pile_coverage_music({ pct }),
  [Domain.PODCASTS]: (pct) => m.pile_coverage_podcasts({ pct }),
};

/** "38 titles", "12 games". */
export const PILE_ENTRIES: Record<StatsDomain, (count: number) => string> = {
  [Domain.MEDIA]: (count) =>
    count === 1
      ? m.media_library_count_one({ count })
      : m.media_library_count_many({ count }),
  [Domain.GAMES]: (count) =>
    count === 1
      ? m.game_library_count_one({ count })
      : m.game_library_count_many({ count }),
  [Domain.BOOKS]: (count) =>
    count === 1
      ? m.book_library_count_one({ count })
      : m.book_library_count_many({ count }),
  [Domain.MUSIC]: (count) =>
    count === 1
      ? m.music_library_count_one({ count })
      : m.music_library_count_many({ count }),
  [Domain.PODCASTS]: (count) =>
    count === 1
      ? m.podcast_library_count_one({ count })
      : m.podcast_library_count_many({ count }),
};

/** Nothing left, or nothing we can put a figure on: the pile isn't shown. */
export function isPileEmpty(pile: PileSummaryDto): boolean {
  return pile.counted === 0 || pile.amount === 0;
}

/** "sur 94 % des livres" when part of the pile had no data, else null. */
function pileCoverage(
  domain: StatsDomain,
  pile: PileSummaryDto,
): string | null {
  const coverage = COVERAGE[domain];
  if (!coverage || pile.counted >= pile.entries) return null;
  return coverage(Math.round((pile.counted / pile.entries) * 100));
}

/** The library header's suffix: "~640 h à jouer · estimé sur 71 % des jeux". */
export function pileHeaderLabel(
  domain: StatsDomain,
  pile: PileSummaryDto,
): string | null {
  if (isPileEmpty(pile)) return null;
  const amount =
    pile.unit === "PAGES"
      ? m.pile_pages({ count: formatNumber(pile.amount) })
      : formatHours(pile.amount);
  return [
    PHRASE[domain](`${approx(pile)}${amount}`),
    pileCoverage(domain, pile),
  ]
    .filter(Boolean)
    .join(" · ");
}

/** The /stats tile: figure, unit, label and hint, StatTile-shaped. */
export function pileTile(domain: StatsDomain, pile: PileSummaryDto) {
  const { value, unit } =
    pile.unit === "PAGES"
      ? { value: formatNumber(pile.amount), unit: m.pile_pages_short() }
      : hoursParts(pile.amount);
  return {
    value: `${approx(pile)}${value}`,
    unit: ` ${unit}`,
    label: TILE_LABEL[domain](),
    hint: pileCoverage(domain, pile) ?? PILE_ENTRIES[domain](pile.entries),
  };
}

/**
 * What's left of one series on its page: the aired, unwatched episodes,
 * specials (season 0) aside — the same count as its progress bar, timed by
 * the same length rule as the API's pile. Null when nothing's left.
 */
export function timeLeftToWatch(
  type: MediaType,
  itemRuntimeMin: number | null,
  seasons: MediaDetailSeasonDto[],
  now = new Date(),
): { minutes: number; estimated: boolean } | null {
  const left = seasons
    .filter((season) => season.number !== 0)
    .flatMap((season) => season.episodes)
    .filter(
      (e) => !e.seen && (e.airDate === null || new Date(e.airDate) <= now),
    );
  if (left.length === 0) return null;

  return episodesTimeLeft(type, itemRuntimeMin, left);
}
