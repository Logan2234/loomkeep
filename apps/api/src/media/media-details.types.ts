import type { MovieReleaseDate } from "@loomkeep/shared/rules";
import type { MediaSummaryResponseDto } from "./dto/media-summary-response.dto";

// A media's details as the catalogue source returns them, before the library
// state is added (MediaDetailResponseDto): what MediaItemService.getLiveDetails
// builds from a provider's answer.

/** What the catalogue source itself knows about one episode. */
interface EpisodeSourceDetails {
  /** Synopsis, in the viewer's language when the source has it (TMDB). */
  overview: string | null;
  /** TMDB still, or AniList's Crunchyroll thumbnail. */
  stillUrl: string | null;
  /** The source's own score (TMDB, /10); null when nobody has voted yet. */
  voteAverage: number | null;
  voteCount: number | null;
  /** Where to stream it (AniList's Crunchyroll links). */
  streamingUrl: string | null;
  streamingSite: string | null;
}

/** What the catalogue source itself knows about one season (TMDB only). */
interface SeasonSourceDetails {
  overview: string | null;
  coverUrl: string | null;
  /** First broadcast ("2024-03-08T00:00:00.000Z"). */
  airDate: string | null;
  /** The source's own average score (TMDB, /10). */
  voteAverage: number | null;
}

interface LiveEpisode extends EpisodeSourceDetails {
  /** Internal ID, only present once the media is persisted. */
  id: string | null;
  number: number;
  title: string | null;
  /**
   * A date (TMDB, midnight UTC), or an exact broadcast time for anime
   * (AniList's airing schedule).
   */
  airDate: string | null;
  /** The episode's own length in minutes, when the source gives one. */
  runtimeMin: number | null;
}

interface LiveSeason extends SeasonSourceDetails {
  id: string | null;
  number: number;
  title: string | null;
  episodes: LiveEpisode[];
}

/** Full media details, fetched live from the source (seasons included for series/anime). */
export interface MediaDetails extends MediaSummaryResponseDto {
  releaseDate?: string | null;
  movieReleaseDates?: MovieReleaseDate[];
  overview: string | null;
  backdropUrl: string | null;
  genres: string[];
  /** In-production / ended / releasing… free-form, source-dependent. */
  status: string | null;
  /** Film length, or a series' average episode length; null if unknown. */
  runtimeMin: number | null;
  seasons: LiveSeason[];
}
