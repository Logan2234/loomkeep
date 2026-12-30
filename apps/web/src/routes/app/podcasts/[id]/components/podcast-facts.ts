import type { PodcastDetailDto } from "#lib/api/generated/contracts.js";
import { m } from "#lib/paraglide/messages.js";
import { getLocale } from "#lib/paraglide/runtime.js";
import { formatDate, formatRuntime } from "#lib/ui/format.js";
import { genreLabel } from "#lib/work/genre-label.js";

export interface PodcastFact {
  label: string;
  value: string;
  href?: string;
}

/** "en-us" as "American English"; a tag no one can read stays out. */
function languageName(tag: string): string | null {
  try {
    const name = new Intl.DisplayNames([getLocale()], { type: "language" }).of(
      tag,
    );
    if (!name || name.toLowerCase() === tag) return null;
    return name.charAt(0).toUpperCase() + name.slice(1);
  } catch {
    return null;
  }
}

/** What the catalogue knows of a show, for its page's details. */
export function podcastFacts(
  detail: Pick<
    PodcastDetailDto,
    "latestEpisodeAt" | "language" | "genres" | "siteUrl"
  >,
  /** Read from its episodes, once they are known. */
  pace: { rhythm: string | null; usualSec: number | null },
): PodcastFact[] {
  const { latestEpisodeAt, genres, siteUrl } = detail;
  const language = detail.language && languageName(detail.language);
  const facts: PodcastFact[] = [];

  if (latestEpisodeAt) {
    facts.push({
      label: m.podcast_latest_episode(),
      value: formatDate(latestEpisodeAt),
    });
  }

  if (pace.rhythm) {
    facts.push({ label: m.podcast_rhythm(), value: pace.rhythm });
  }

  if (pace.usualSec) {
    facts.push({
      label: m.podcast_usual_length(),
      value: formatRuntime(pace.usualSec / 60),
    });
  }

  if (language) facts.push({ label: m.common_language(), value: language });

  if (genres.length > 0) {
    facts.push({
      label: m.podcast_categories(),
      value: genres.map(genreLabel).join(", "),
    });
  }

  if (siteUrl) {
    facts.push({
      label: m.podcast_website(),
      value: new URL(siteUrl).hostname.replace(/^www\./, ""),
      href: siteUrl,
    });
  }

  return facts;
}
