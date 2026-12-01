import { ReviewResponseDto } from "./review-response.dto";
import { ReviewTargetSummaryResponseDto } from "./review-target-summary-response.dto";

/** A review plus its resolved target, for the "Mes reviews" screen. */
export class MyReviewResponseDto extends ReviewResponseDto {
  target!: ReviewTargetSummaryResponseDto | null;
}
