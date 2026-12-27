import { ErrorCode } from "@loomkeep/shared/catalog";
import { Injectable } from "@nestjs/common";
import { AppException } from "../../../common/app.exception";
import type { MediaSummaryResponseDto } from "../../../media/dto/media-summary-response.dto";
import { TmdbProvider } from "../../../media/providers/tmdb.provider";
import type { ImportMatchResponseDto } from "../../dto/import-match-response.dto";
import { hasTitle } from "../../import-values.util";
import type { ImportMovie, ImportShow } from "../../media-import-model";

/**
 * Catalogue resolution contract shared by media import sources. `null` is a
 * title the catalogue doesn't know; a catalogue that doesn't answer throws,
 * so the plan never passes an outage off as a missing title.
 */
export interface MediaImportMatchResolver {
  resolveShow(show: ImportShow): Promise<ImportMatchResponseDto | null>;
  resolveMovie(movie: ImportMovie): Promise<ImportMatchResponseDto | null>;
}

/**
 * Resolves a media import's raw shows/movies against the TMDB catalogue.
 * Split out of {@link MediaImportSource} so the resolution rules (which
 * external id to try first, when to fall back to a title/year search) can be
 * tested in isolation from the plan/commit mechanics.
 */
@Injectable()
export class MediaMatchResolver implements MediaImportMatchResolver {
  constructor(private readonly tmdb: TmdbProvider) {}

  /**
   * Resolve a show to a catalogue match: a TMDB id (when the source has one)
   * settles it in a single call; otherwise fall back to TVDB, then IMDb.
   */
  resolveShow({
    externalIds: { tmdb, tvdb, imdb },
  }: ImportShow): Promise<ImportMatchResponseDto | null> {
    return firstMatch([
      tmdb && (() => this.tmdb.getSeriesSummaryByTmdbId(tmdb)),
      tvdb && (() => this.tmdb.findSeriesSummaryByTvdbId(tvdb)),
      imdb && (() => this.tmdb.findSeriesSummaryByImdbId(imdb)),
    ]);
  }

  /**
   * Resolve a movie to a catalogue match: TMDB id, then IMDb id, then a
   * confident title/year search as a last resort (TV Time carries neither id).
   */
  resolveMovie({
    title,
    year,
    externalIds: { tmdb, imdb },
  }: ImportMovie): Promise<ImportMatchResponseDto | null> {
    return firstMatch([
      tmdb && (() => this.tmdb.getMovieSummaryByTmdbId(tmdb)),
      imdb && (() => this.tmdb.findMovieSummaryByImdbId(imdb)),
      async () =>
        pickMovie(await this.tmdb.search(title, "MOVIE"), title, year),
    ]);
  }
}

/**
 * The first lookup's hit, in order. One that fails leaves the next a chance;
 * its error only comes out when none of them finds the title.
 */
async function firstMatch(
  lookups: (
    (() => Promise<MediaSummaryResponseDto | null>) | string | undefined
  )[],
): Promise<ImportMatchResponseDto | null> {
  let outage: unknown = null;

  for (const lookup of lookups) {
    if (typeof lookup !== "function") continue;

    try {
      const summary = await lookup();
      if (summary) return toMatch(summary);
    } catch (err) {
      if (!isUnknownId(err)) outage ??= err;
    }
  }

  if (outage) throw outage;
  return null;
}

/** An id the catalogue has removed or merged, as opposed to an outage. */
export const isUnknownId = (err: unknown): boolean =>
  err instanceof AppException && err.code === ErrorCode.CatalogItemNotFound;

export function toMatch(
  summary: MediaSummaryResponseDto,
): ImportMatchResponseDto {
  return {
    source: summary.source,
    sourceId: summary.sourceId,
    type: summary.type,
    title: summary.title,
    year: summary.year,
    coverUrl: summary.coverUrl,
  };
}

/**
 * Confident movie match only: exact (case-insensitive) title, preferring a
 * matching year. Anything fuzzier is left for manual validation.
 */
function pickMovie(
  summaries: MediaSummaryResponseDto[],
  title: string,
  year: number | null,
): MediaSummaryResponseDto | null {
  const exact = summaries.filter((s) => hasTitle(s, title));
  if (exact.length === 0) return null;

  if (year !== null) {
    const sameYear = exact.find(
      (s) => s.year !== null && Math.abs(s.year - year) <= 1,
    );
    if (sameYear) return sameYear;
  }

  return exact[0];
}
