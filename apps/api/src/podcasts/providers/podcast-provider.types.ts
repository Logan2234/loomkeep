import type { PodcastEpisodeType, PodcastSource } from "@loomkeep/shared/enums";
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
  /** To be heard in order, from the first episode. */
  serial: boolean;
}

export interface ProviderPodcastEpisode {
  /** The feed's own id for it, unique in its show only. */
  guid: string;
  title: string;
  type: PodcastEpisodeType;
  publishedAt: Date;
  durationSec: number | null;
  season: number | null;
  number: number | null;
  /** Plain text. */
  overview: string | null;
  /** Its page, or its audio file when the feed gives no page. */
  url: string | null;
}

/** A show found by a search, with the addresses its feeds have or had. */
export interface ProviderPodcastFeeds {
  summary: PodcastSummaryResponseDto;
  feedUrls: string[];
}

export interface ProviderPodcastEpisodes {
  episodes: ProviderPodcastEpisode[];
  /** False when the source stopped at its limit: older ones may exist. */
  complete: boolean;
}
