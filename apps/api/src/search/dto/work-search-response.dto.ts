import type { MessageWorkKind } from "@loomkeep/shared/contracts";
import type { Domain } from "@loomkeep/shared/enums";

/**
 * A work `GET /search/works` found, on the instance or in a catalogue, or that
 * the member added lately.
 */
export class WorkSearchHitResponseDto {
  kind!: MessageWorkKind;
  title!: string;

  /** A book's first author or an album's artists; null for the other works. */
  by!: string | null;
  imageUrl!: string | null;

  /** Client route to the work's page. */
  href!: string;
  year!: number | null;
  isAdult!: boolean;

  /** The viewer's library status for it; null when they don't track it. */
  status!: string | null;
}

export class WorkSearchResultResponseDto {
  /** Best match first, every enabled domain mixed. */
  items!: WorkSearchHitResponseDto[];

  /**
   * Enabled domains whose catalogue didn't answer, or not in time: some of
   * their works may be missing.
   */
  unavailable!: Domain[];
}
