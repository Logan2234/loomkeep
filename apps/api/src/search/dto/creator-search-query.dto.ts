import { Locale } from "@loomkeep/shared/catalog";
import {
  IsIn,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
} from "class-validator";

export class CreatorSearchQueryDto {
  @IsString()
  @MinLength(2)
  @MaxLength(100)
  q!: string;

  /** `people`: only TMDB people and Open Library authors, more of each. */
  @IsOptional()
  @IsIn(["all", "people"])
  scope?: "all" | "people";

  // The client's active UI locale, for known-for titles in that language.
  @IsOptional()
  @IsIn(Locale)
  lang?: string;
}
