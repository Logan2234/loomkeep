/** One community/critic score, kept as a display string (e.g. "8.5", "91%"). */
export class RatingResponseDto {
  /** Short label: "TMDB", "AniList", "IMDb", "RT", "Metacritic". */
  source!: string;
  score!: string;

  /** External link to the score's source, when one is known (e.g. IMDb). */
  url?: string;
}
