import type { WorkDomain } from "@loomkeep/shared/catalog";
import type { MessageWorkKind } from "@loomkeep/shared/contracts";
import { workPath } from "@loomkeep/shared/rules";

// Maps a list of catalogue summaries to the item shape RelatedCarousel expects.

interface CarouselSource {
  sourceId: string;
  coverUrl: string | null;
  title: string;
  year: number | null;
  isAdult: boolean;
}

export interface CarouselItem {
  key: string;
  href: string;
  cover: string | null;
  title: string;
  kind: MessageWorkKind;
  year: number | null;
  adult: boolean;
}

const KIND_OF = {
  GAMES: "GAME",
  BOOKS: "BOOK",
} as const satisfies Partial<Record<WorkDomain, MessageWorkKind>>;

/**
 * Builds RelatedCarousel items from summaries sharing a source id, linking each
 * to its page in `domain`.
 */
export const toCarouselItems = (
  list: CarouselSource[],
  domain: keyof typeof KIND_OF,
): CarouselItem[] =>
  list.map((x) => ({
    key: x.sourceId,
    href: workPath({ domain, sourceId: x.sourceId }),
    cover: x.coverUrl,
    title: x.title,
    kind: KIND_OF[domain],
    year: x.year,
    adult: x.isAdult,
  }));
