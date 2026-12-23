import type {
  CreatorSearchHitDto,
  WorkSearchHitDto,
} from "#lib/api/generated/contracts.js";

export type BestMatch =
  | { kind: "work"; hit: WorkSearchHitDto }
  | { kind: "creator"; hit: CreatorSearchHitDto };

const fold = (value: string) =>
  value
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();

/**
 * The one answer most likely meant: a work titled as typed, else the person,
 * studio or franchise named so, else the first work found.
 */
export function bestMatch(
  query: string,
  works: WorkSearchHitDto[],
  creators: CreatorSearchHitDto[],
): BestMatch | null {
  const typed = fold(query);
  const [work] = works;
  if (work && fold(work.title) === typed) return { kind: "work", hit: work };

  const creator = creators.find(
    (hit) => hit.strong && fold(hit.name) === typed,
  );
  if (creator) return { kind: "creator", hit: creator };

  return work ? { kind: "work", hit: work } : null;
}

/** The picture standing for it: a franchise's best rated game. */
export function bestCover({ kind, hit }: BestMatch): string | null {
  return kind === "creator" && hit.kind === "FRANCHISE"
    ? (hit.covers[0] ?? null)
    : hit.imageUrl;
}
