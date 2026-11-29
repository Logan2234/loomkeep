/** A streaming platform where a title is available (from TMDB / JustWatch). */
export interface WatchProviderDto {
  /** TMDB's provider id, what `UserDto.watchProviderIds` holds. */
  id: number;
  name: string;
  logoUrl: string | null;
}
