import type { CreatorSearchHitDto } from "#lib/api/generated/contracts.js";
import {
  creatorHref,
  franchiseHref,
  studioHref,
} from "#lib/creators/creator-href.js";
import { GROUP_LABELS } from "#lib/creators/group-labels.js";
import { m } from "#lib/paraglide/messages.js";
import { formatRegion, joinMeta } from "#lib/ui/format.js";
import { Domain } from "@loomkeep/shared/enums";

/** Cards the search shows at most in its creators row. */
const CREATOR_ROW_SIZE = 6;

/** "@villeneuve": people only, no works. */
const PEOPLE_PREFIX = "@";

export function parseCreatorQuery(raw: string): {
  people: boolean;
  text: string;
} {
  const trimmed = raw.trim();
  return trimmed.startsWith(PEOPLE_PREFIX)
    ? { people: true, text: trimmed.slice(PEOPLE_PREFIX.length).trim() }
    : { people: false, text: trimmed };
}

const SOURCE_DOMAIN = {
  tmdb: Domain.MEDIA,
  igdb: Domain.GAMES,
  openlibrary: Domain.BOOKS,
  musicbrainz: Domain.MUSIC,
} as const;

/** The domain whose catalogue found the creator. */
export function creatorDomain(hit: Pick<CreatorSearchHitDto, "source">) {
  return SOURCE_DOMAIN[hit.source];
}

/**
 * The creators a tab shows: its own domain's, or all of them on "Tout";
 * only the strong matches unless asked for every one.
 */
export function rowCreators(
  hits: CreatorSearchHitDto[],
  tab: Domain | "ALL",
  strongOnly: boolean,
  size = CREATOR_ROW_SIZE,
): CreatorSearchHitDto[] {
  return hits
    .filter((hit) => tab === "ALL" || creatorDomain(hit) === tab)
    .filter((hit) => !strongOnly || hit.strong)
    .slice(0, size);
}

export function creatorHitHref(hit: CreatorSearchHitDto): string {
  if (hit.kind === "FRANCHISE") return franchiseHref(hit);
  if (hit.kind === "STUDIO") return studioHref("COMPANY", hit) ?? "";
  return creatorHref(hit) ?? "";
}

/** What tells the creator apart from a namesake: trade, known titles, country. */
export function creatorHitLine(hit: CreatorSearchHitDto): string {
  const region = hit.country ? formatRegion(hit.country) : null;

  if (hit.kind === "FRANCHISE") return m.creator_franchise();

  if (hit.kind === "STUDIO") {
    if (hit.source === "tmdb")
      return joinMeta(m.creator_studio_company(), region);
    const trade =
      hit.developer && hit.publisher
        ? m.search_creator_developer_publisher()
        : hit.developer
          ? m.search_creator_developer()
          : hit.publisher
            ? m.search_creator_publisher()
            : m.creator_studio_game_company();
    return joinMeta(trade, region);
  }

  const known = hit.knownFor.join(", ") || null;
  const trade =
    hit.source === "openlibrary"
      ? m.book_author()
      : hit.source === "musicbrainz"
        ? m.creator_artist()
        : hit.role
          ? GROUP_LABELS[hit.role]()
          : null;
  return joinMeta(trade, known);
}

/** Up to two initials, for a creator with no photo or logo. */
export function creatorInitials(name: string): string {
  return name
    .split(/\s+/)
    .filter((word) => /^\p{L}/u.test(word))
    .slice(0, 2)
    .map((word) => word[0].toUpperCase())
    .join("");
}
