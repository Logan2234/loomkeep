import { Locale } from "@loomkeep/shared/catalog";
import { Type } from "class-transformer";
import { IsIn, IsInt, IsOptional, Max, Min } from "class-validator";

export class DiscoverQueryDto {
  // 1-based; TMDB serves 20 titles a page and no page past 500.
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(500)
  page?: number;

  // The client's active UI locale, for titles and posters in that language.
  @IsOptional()
  @IsIn(Locale)
  lang?: string;
}
