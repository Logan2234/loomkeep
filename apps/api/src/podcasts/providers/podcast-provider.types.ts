import type { PodcastSource } from "@loomkeep/shared/enums";
import type { ProviderExternalId } from "../../common/provider-external-id";
import type { PodcastSummaryResponseDto } from "../dto/podcast-summary-response.dto";

/** Everything a provider knows about one show, in canonical form. */
export interface ProviderPodcastDetails {
  summary: PodcastSummaryResponseDto;
  externalIds: ProviderExternalId<PodcastSource>[];
  /** Plain text. */
  overview: string | null;
  genres: string[];
  /** The feed's own language tag ("fr", "en-us"). */
  language: string | null;
  siteUrl: string | null;
  /** ISO date of the newest episode the source knows. */
  latestEpisodeAt: string | null;
}
