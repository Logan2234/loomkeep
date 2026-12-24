import { REVIEW_TEXT_MAX_LENGTH } from "@loomkeep/shared/contracts";
import {
  ReviewVisibility as ReviewVisibilityEnum,
  type ReviewVisibility,
} from "@loomkeep/shared/enums";
import {
  IsBoolean,
  IsIn,
  IsOptional,
  IsString,
  MaxLength,
} from "class-validator";
import { IsRating } from "../../common/rating-step.validator";

export class UpsertReviewBody {
  // Mandatory /10 rating, in half points.
  @IsRating()
  rating!: number;

  @IsOptional()
  @IsString()
  @MaxLength(REVIEW_TEXT_MAX_LENGTH)
  text?: string | null;

  @IsOptional()
  @IsIn(Object.values(ReviewVisibilityEnum))
  visibility?: ReviewVisibility;

  /** Omitted on update = keep the current flag. */
  @IsOptional()
  @IsBoolean()
  spoilerTag?: boolean;
}
