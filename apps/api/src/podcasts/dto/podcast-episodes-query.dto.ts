import { IsIn, IsOptional, IsString } from "class-validator";

/** Query of a show's episode list. */
export class PodcastEpisodesQueryDto {
  @IsOptional()
  @IsString()
  page?: string;

  @IsOptional()
  @IsString()
  limit?: string;

  /** By release date. Default `desc`, the newest first. */
  @IsOptional()
  @IsIn(["asc", "desc"])
  order?: "asc" | "desc";

  /** `true`: only the ones the current user hasn't listened to. */
  @IsOptional()
  @IsIn(["true", "false"])
  unheard?: "true" | "false";

  /** `true`: only the ones the current user starred. */
  @IsOptional()
  @IsIn(["true", "false"])
  favorite?: "true" | "false";
}
