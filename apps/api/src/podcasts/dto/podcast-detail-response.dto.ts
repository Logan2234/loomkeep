import { PodcastSource } from "@loomkeep/shared/enums";
import { ApiProperty } from "@nestjs/swagger";
import { PodcastEntryResponseDto } from "./podcast-entry-response.dto";

/**
 * Everything the show's page needs in one call: catalogue metadata (the
 * stored copy, else fetched live) + the current user's library state. `entry`
 * is null when the show is not in the library.
 */
export class PodcastDetailResponseDto {
  // See music-summary-response.dto.ts: single-member enum, needs an explicit hint.
  @ApiProperty({ enum: PodcastSource })
  source!: PodcastSource;

  sourceId!: string;
  title!: string;
  author!: string | null;
  coverUrl!: string | null;

  /** Plain text. */
  overview!: string | null;

  /** Apple's main categories, in English. */
  genres!: string[];

  /** The feed's own language tag ("fr", "en-us"). */
  language!: string | null;
  siteUrl!: string | null;

  /** When its newest known episode came out (ISO). */
  latestEpisodeAt!: string | null;

  /** Cached work id when a public discussion can exist; null for a live-only item. */
  commentTargetId!: string | null;
  entry!: PodcastEntryResponseDto | null;
}

/** A show's catalogue details, before the listener's library state is added. */
export type PodcastDetails = Omit<
  PodcastDetailResponseDto,
  "commentTargetId" | "entry"
>;
