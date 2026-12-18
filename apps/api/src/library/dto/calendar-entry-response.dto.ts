import { GameItemResponseDto } from "../../games/dto/game-item-response.dto";
import { MediaItemResponseDto } from "../../media/dto/media-item-response.dto";

/** An album in the release calendar (MUS-34). */
export class CalendarAlbumResponseDto {
  /** The stored album's id. */
  id!: string;

  /** Its MusicBrainz release group: the album page's id. */
  sourceId!: string;
  title!: string;
  artists!: string[];
  coverUrl!: string | null;
}

/** An upcoming episode, local movie release, game or album release from the user's library. */
export class CalendarEntryResponseDto {
  /** The show or movie; null for a game. */
  mediaItem!: MediaItemResponseDto | null;

  /** The game; null for a show or movie. */
  game!: GameItemResponseDto | null;

  /** The album; null for anything else. */
  album!: CalendarAlbumResponseDto | null;

  /** The user's library entry for the work — the target for muting its alerts. */
  entryId!: string;

  /** Show-level mute; for movies, games and albums, true means the user has not opted into a release reminder. */
  episodeAlertsMuted!: boolean;

  /**
   * The show's regular episodes aired before today that the user hasn't
   * watched — the backlog to catch up on before this one.
   */
  episodesBehind!: number;
  seasonNumber!: number | null;
  episodeNumber!: number | null;
  releaseRegion?: string;
  releaseType?: "cinema" | "digital";

  /** A game or an album dated to a month sits on its 1st. */
  releasePrecision?: "DAY" | "MONTH";
  episodeTitle!: string | null;

  /** The episode ends its season (TMDB's `finale`). */
  seasonFinale?: boolean;

  /**
   * The release day, today or later, as its midnight UTC ("2024-03-08T00:00:00.000Z"):
   * a calendar day, to be read from its first ten characters.
   */
  airDate!: string;
}
