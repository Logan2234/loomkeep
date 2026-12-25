import type { PodcastDetailDto } from "#lib/api/generated/contracts.js";
import { m } from "#lib/paraglide/messages.js";
import { getLocale } from "#lib/paraglide/runtime.js";
import { formatDate } from "#lib/ui/format.js";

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

  if (language) facts.push({ label: m.common_language(), value: language });

  if (genres.length > 0) {
    facts.push({ label: m.podcast_categories(), value: genres.join(", ") });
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
