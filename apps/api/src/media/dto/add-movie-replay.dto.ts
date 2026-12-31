import { IsDateString, IsOptional } from "class-validator";

export class AddMovieReplayDto {
  /**
   * When a past rewatch ended: it earns nothing and isn't announced. Left out,
   * the rewatch has just ended.
   */
  @IsOptional()
  @IsDateString()
  finishedAt?: string;
}
