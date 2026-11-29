/** A streaming platform where a title is available (from TMDB / JustWatch). */
export class WatchProviderResponseDto {
  /** TMDB's provider id, what `UserDto.watchProviderIds` holds. */
  id!: number;
  name!: string;
  logoUrl!: string | null;
}
