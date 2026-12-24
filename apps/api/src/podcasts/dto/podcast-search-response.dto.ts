import { PodcastSummaryResponseDto } from "./podcast-summary-response.dto";

export class PodcastSearchResponseDto {
  results!: PodcastSummaryResponseDto[];
}
