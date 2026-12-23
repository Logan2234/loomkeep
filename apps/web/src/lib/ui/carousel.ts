import type { WorkDomain } from "@loomkeep/shared/catalog";
import { workPath } from "@loomkeep/shared/rules";

// Maps a list of catalogue summaries to the item shape RelatedCarousel expects.

interface CarouselSource {
  sourceId: string;
  coverUrl: string | null;
  title: string;
}

export interface CarouselItem {
  key: string;
  href: string;
  cover: string | null;
  title: string;
}

/**
 * Builds RelatedCarousel items from summaries sharing a source id, linking each
 * to its page in `domain`.
 */
export const toCarouselItems = (
  list: CarouselSource[],
  domain: Exclude<WorkDomain, "MEDIA">,
): CarouselItem[] =>
  list.map((x) => ({
    key: x.sourceId,
    href: workPath({ domain, sourceId: x.sourceId }),
    cover: x.coverUrl,
    title: x.title,
  }));
