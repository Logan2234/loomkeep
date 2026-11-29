import type { Domain } from "@loomkeep/shared/enums";

/** Per-domain library visibility + count + favorites shown on a profile. */
export class ProfileDomainStatResponseDto {
  domain!: Domain;

  /** Whether the viewer may see this domain's library (LIBRARY facet). */
  visible!: boolean;

  /** Number of library items in this domain (0 when not visible). */
  count!: number;

  /** Number of favorited items in this domain (0 when not visible). */
  favorites!: number;
}
