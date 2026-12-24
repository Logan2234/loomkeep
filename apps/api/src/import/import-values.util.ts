/**
 * Rows are resolved against the catalogues a few at a time: fast enough for a
 * typical export while staying polite to their APIs.
 */
export const RESOLVE_CONCURRENCY = 5;

export function parseYear(raw: string | undefined): number | null {
  const year = Number.parseInt(raw ?? "", 10);
  return Number.isFinite(year) ? year : null;
}

/**
 * Whether a catalogue result bears exactly this title, whatever the case.
 * Exports carry original-language titles while TMDB's `title` is localized,
 * so its original title counts too.
 */
export function hasTitle(
  work: { title: string; originalTitle?: string | null },
  title: string,
): boolean {
  const wanted = normalize(title);
  return [work.title, work.originalTitle].some(
    (candidate) => !!candidate && normalize(candidate) === wanted,
  );
}

function normalize(title: string): string {
  return title.toLowerCase().trim();
}
