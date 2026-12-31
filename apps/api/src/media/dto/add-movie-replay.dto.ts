import { IsDateString, IsOptional } from "class-validator";

export class AddMovieReplayDto {
  /**
   * When a past rewatch ended, null when the viewer can't tell: it earns
   * nothing and isn't announced. Left out, the rewatch has just ended.
   */
  @IsOptional()
  @IsDateString()
  finishedAt?: string | null;
}
