import type { MediaType } from "@loomkeep/shared/enums";

/** A catalogue title a source item resolved to (auto or via manual search). */
export class ImportMatchResponseDto {
  /** Catalogue source enum value (TMDB / ANILIST / OPEN_LIBRARY / IGDB). */
  source!: string;
  sourceId!: string;

  /** Media only (MOVIE/SERIES/ANIME): TMDB namespaces ids by type. */
  type?: MediaType;
  title!: string;
  year!: number | null;
  coverUrl!: string | null;
}
