import type { PodcastStatus } from "@loomkeep/shared/enums";
import { PodcastItemResponseDto } from "./podcast-item-response.dto";

export class PodcastEntryResponseDto {
  id!: string;
  podcast!: PodcastItemResponseDto;
  status!: PodcastStatus;

  /** 0–10, half-points allowed. */
  rating!: number | null;
  notes!: string | null;
  favorite!: boolean;
  startedAt!: string | null;
  finishedAt!: string | null;

  /** When the entry was added to the library (ISO). */
  createdAt!: string;

  /** The user is told of new episodes, in their release summary. */
  episodeAlertsEnabled!: boolean;

  /** Episodes out since the show was started and not heard yet; 0 unless it is being listened to. */
  episodesToListen!: number;

  /** How long they last; null when nothing waits or no length is known. */
  waitingMin!: number | null;
}

/** A show with episodes waiting, and the latest of them. */
export class PodcastToListenResponseDto extends PodcastEntryResponseDto {
  latestEpisodeTitle!: string;
  latestEpisodeDurationSec!: number | null;
}
