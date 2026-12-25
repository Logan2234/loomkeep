import type { CatalogSource, MediaType } from "@loomkeep/shared/enums";
import { Injectable, Logger } from "@nestjs/common";
import { Prisma } from "@prisma/client";
import { PrismaService } from "../prisma/prisma.service";
import type { ProviderMediaDetails } from "./providers/provider.types";
import { TmdbProvider } from "./providers/tmdb.provider";

// The language the base MediaItem row's own title/overview/genres are always
// fetched in (providers default to English when no `lang` is passed). Only
// non-default locales ever get a MediaItemTranslation row — a translation
// for the default locale would just duplicate the base row.
const DEFAULT_LOCALE = "en";

export interface MediaTranslation {
  title: string;
  overview: string | null;
  genres: string[];
}

function translationFields(details: ProviderMediaDetails): MediaTranslation {
  return {
    title: details.summary.title,
    overview: details.overview,
    genres: details.genres,
  };
}

/** A localized text worth storing: present, and not just the English one again. */
function localizedText(
  localized: string | null,
  base: string | null,
): string | null {
  const text = localized?.trim() || null;
  return text && text !== base ? text : null;
}

// What TMDB answers for an episode with no title in the requested language
// ("Épisode 5", "Episodio 5"): a placeholder, never worth replacing the
// English title with.
const GENERIC_EPISODE_TITLE = /^(episode|épisode|episodio)\s+\d+$/iu;

function localizedEpisodeTitle(
  localized: string | null,
  base: string | null,
): string | null {
  const text = localizedText(localized, base);
  return text && !GENERIC_EPISODE_TITLE.test(text) ? text : null;
}

/**
 * A media's titles and synopses in the languages other than its base row's.
 */
@Injectable()
export class MediaTranslationService {
  private readonly logger = new Logger(MediaTranslationService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly tmdbProvider: TmdbProvider,
  ) {}

  /**
   * The title/overview/genres for `mediaItemId` in `locale`, when it's not
   * the default (English) locale already carried by the base row. Fetches
   * live and persists a new MediaItemTranslation row the first time this
   * locale is requested for this item; every later call (including the next
   * scheduled refresh — see `refresh()`) reuses/updates that same row.
   */
  async translationFor(
    mediaItemId: string,
    _source: CatalogSource,
    sourceId: string,
    type: MediaType,
    locale: string,
  ): Promise<MediaTranslation | null> {
    if (locale === DEFAULT_LOCALE) return null;

    const existing = await this.prisma.mediaItemTranslation.findUnique({
      where: { mediaItemId_locale: { mediaItemId, locale } },
    });
    if (existing) return existing;

    const details = await this.tmdbProvider.getDetails(sourceId, type, locale);
    const translation = await this.prisma.mediaItemTranslation.upsert({
      where: { mediaItemId_locale: { mediaItemId, locale } },
      update: translationFields(details),
      create: { mediaItemId, locale, ...translationFields(details) },
    });
    await this.storeSeasonTranslations(mediaItemId, locale, details);
    return translation;
  }

  /**
   * Season and episode titles/synopses from a localized fetch, stored next
   * to the base (English) rows. Episodes are rewritten in one go per locale
   * — one delete and one insert, whatever the show's length.
   */
  private async storeSeasonTranslations(
    mediaItemId: string,
    locale: string,
    details: ProviderMediaDetails,
  ): Promise<void> {
    if (details.seasons.length === 0) return;

    const stored = await this.prisma.season.findMany({
      where: { mediaItemId },
      select: {
        id: true,
        number: true,
        title: true,
        overview: true,
        episodes: { select: { id: true, number: true, title: true } },
      },
    });
    const byNumber = new Map(stored.map((s) => [s.number, s]));

    const episodeRows: Prisma.EpisodeTranslationCreateManyInput[] = [];

    for (const season of details.seasons) {
      const base = byNumber.get(season.number);
      if (!base) continue;

      const fields = {
        title: localizedText(season.title, base.title),
        overview: localizedText(season.overview, base.overview),
      };
      await this.prisma.seasonTranslation.upsert({
        where: { seasonId_locale: { seasonId: base.id, locale } },
        update: fields,
        create: { seasonId: base.id, locale, ...fields },
      });

      const episodes = new Map(base.episodes.map((e) => [e.number, e]));

      for (const episode of season.episodes) {
        const target = episodes.get(episode.number);
        if (!target) continue;
        const title = localizedEpisodeTitle(episode.title, target.title);
        const overview = episode.overview?.trim() || null;

        if (title || overview) {
          episodeRows.push({ episodeId: target.id, locale, title, overview });
        }
      }
    }

    const episodeIds = stored.flatMap((s) => s.episodes.map((e) => e.id));
    await this.prisma.$transaction([
      this.prisma.episodeTranslation.deleteMany({
        where: { locale, episodeId: { in: episodeIds } },
      }),
      // A concurrent first view in the same locale inserts the same rows
      // between this delete and insert: skip them instead of failing on P2002.
      this.prisma.episodeTranslation.createMany({
        data: episodeRows,
        skipDuplicates: true,
      }),
    ]);
  }

  /**
   * Titles already cached in `locale` for the given media items, keyed by
   * mediaItemId — a batched read for list views. Deliberately does NOT fetch
   * live for items with no translation yet: a list can hold dozens of items,
   * and lazily populating one requires a live provider call (see
   * `translationFor`), which only happens from the detail page. A title
   * missing here just means the caller falls back to the base (English)
   * title until someone views that item's detail page in this locale.
   */
  async translatedTitles(
    mediaItemIds: string[],
    locale: string,
  ): Promise<Map<string, string>> {
    if (locale === DEFAULT_LOCALE || mediaItemIds.length === 0)
      return new Map();

    const rows = await this.prisma.mediaItemTranslation.findMany({
      where: { mediaItemId: { in: mediaItemIds }, locale },
      select: { mediaItemId: true, title: true },
    });
    return new Map(rows.map((r) => [r.mediaItemId, r.title]));
  }

  /**
   * Refreshes whatever locale translations already exist, on the item's own
   * cycle — see the note on MediaItemTranslation in the Prisma schema.
   */
  async refreshTranslations(
    mediaItemId: string,
    sourceId: string,
    type: MediaType,
  ): Promise<void> {
    const translations = await this.prisma.mediaItemTranslation.findMany({
      where: { mediaItemId },
      select: { locale: true },
    });

    for (const { locale } of translations) {
      try {
        const localized = await this.tmdbProvider.getDetails(
          sourceId,
          type,
          locale,
        );
        await this.prisma.mediaItemTranslation.update({
          where: { mediaItemId_locale: { mediaItemId, locale } },
          data: translationFields(localized),
        });
        await this.storeSeasonTranslations(mediaItemId, locale, localized);
      } catch (err) {
        this.logger.error(
          `Translation refresh failed for media ${mediaItemId} (${locale})`,
          err,
        );
      }
    }
  }
}
