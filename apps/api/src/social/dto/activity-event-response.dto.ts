import type { ActivityDomain, ActivityLevel } from "@loomkeep/shared/contracts";
import type { ActivityType } from "@loomkeep/shared/enums";
import { ActivityActorResponseDto } from "./activity-actor-response.dto";
import { ActivityReactionsResponseDto } from "./activity-reactions-response.dto";

export class ActivityEventResponseDto {
  id!: string;
  type!: ActivityType;
  domain!: ActivityDomain;

  /** "MEDIA" | "GAME" | "BOOK" | "MUSIC" | "PODCAST" — the work's domain, singular. */
  targetType!: string;
  level!: ActivityLevel;

  /** Denormalised target snapshot at emit time. */
  title!: string;
  imageUrl!: string | null;

  /** Client link to the work, or null. */
  href!: string | null;

  /** Kind-specific extras: `{ rating }`, `{ seasonNumber, episodeNumber }`… */
  data!: Record<string, unknown>;
  createdAt!: string;
  actor!: ActivityActorResponseDto;

  /**
   * How many like events were collapsed into this one (read-time aggregation of
   * a binge). 1 for a standalone event; >1 for an aggregated PROGRESS run.
   */
  count!: number;

  reactions!: ActivityReactionsResponseDto;
}
