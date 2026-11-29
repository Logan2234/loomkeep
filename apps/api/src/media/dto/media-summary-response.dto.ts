import type { CatalogSource, MediaType } from "@loomkeep/shared/enums";

/** A media as returned by a live catalogue search (not persisted). */
export class MediaSummaryResponseDto {
  source!: CatalogSource;
  sourceId!: string;
  type!: MediaType;
  title!: string;

  /**
   * Original-language title, when the source provides one (TMDB
   * `original_title`/`original_name`). Lets title matching succeed against the
   * original title even when `title` is a localized (e.g. en-US) variant.
   */
  originalTitle?: string | null;
  year!: number | null;
  coverUrl!: string | null;

  /** 18+ title (TMDB `adult` movies, AniList hentai). Restricted per-account. */
  isAdult!: boolean;
}
