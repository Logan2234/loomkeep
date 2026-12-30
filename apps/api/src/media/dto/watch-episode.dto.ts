import { IsBoolean, IsDateString, IsOptional } from "class-validator";

export class WatchEpisodeDto {
  /** Defaults to now. */
  @IsOptional()
  @IsDateString()
  watchedAt?: string;

  /**
   * Seen again on purpose, from an episode already ticked. Without it, a second
   * viewing within seconds is taken for the same tap sent twice.
   */
  @IsOptional()
  @IsBoolean()
  again?: boolean;
}
