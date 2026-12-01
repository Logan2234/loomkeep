import { EpisodeWatchResponseDto } from "./episode-watch-response.dto";

/** One episode on the unified media page, carrying the user's watch history. */
export class MediaDetailEpisodeResponseDto {
  /** null until the media is persisted (i.e. not yet in anyone's library). */
  id!: string | null;
  number!: number;
  title!: string | null;
  airDate!: string | null;

  /** The episode's own length in minutes, when the source gives one. */
  runtimeMin!: number | null;

  /** Synopsis, in the viewer's language when the source has it (TMDB). */
  overview!: string | null;

  /** TMDB still, or AniList's Crunchyroll thumbnail. */
  stillUrl!: string | null;

  /** The source's own score (TMDB, /10); null when nobody has voted yet. */
  voteAverage!: number | null;
  voteCount!: number | null;

  /** Where to stream it (AniList's Crunchyroll links). */
  streamingUrl!: string | null;
  streamingSite!: string | null;

  /**
   * Reviews the viewer can see; null when the instance has social features
   * off (reviews are then private to their author).
   */
  reviewCount!: number | null;

  /** Their average rating (/10); null when there is none. */
  reviewAverage!: number | null;

  /** The viewer's own rating (/10), when they reviewed it. */
  myRating!: number | null;

  /** Comments in the episode's discussion, tombstones left out. */
  commentCount!: number;
  watchCount!: number;

  /**
   * Watched in the current viewing: ever outside a rewatch, since it began
   * during one — what the episode's tick shows.
   */
  seen!: boolean;

  /** The current user's viewings of this episode (date + rating), most recent first. */
  watches!: EpisodeWatchResponseDto[];
}

/** One season on the unified media page, with its episodes. */
export class MediaDetailSeasonResponseDto {
  id!: string | null;
  number!: number;
  title!: string | null;
  overview!: string | null;
  coverUrl!: string | null;

  /** First broadcast ("2024-03-08T00:00:00.000Z"). */
  airDate!: string | null;

  /** The source's own average score (TMDB, /10). */
  voteAverage!: number | null;

  /**
   * Reviews the viewer can see; null when the instance has social features
   * off (reviews are then private to their author).
   */
  reviewCount!: number | null;

  /** Their average rating (/10); null when there is none. */
  reviewAverage!: number | null;

  /** The viewer's own rating (/10), when they reviewed it. */
  myRating!: number | null;
  episodes!: MediaDetailEpisodeResponseDto[];
}
