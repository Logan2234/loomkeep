import type { OnThisDayKind, StatsDomain } from "@loomkeep/shared/contracts";

/** A work you were on around this date a year ago ("Il y a un an"). */
export class OnThisDayEntryResponseDto {
  domain!: StatsDomain;
  title!: string;
  imageUrl!: string | null;
  href!: string | null;
  kind!: OnThisDayKind;

  /** ISO — the day it happened. */
  date!: string;

  /** Episodes watched that week, for a series; 1 otherwise. */
  count!: number;
}
