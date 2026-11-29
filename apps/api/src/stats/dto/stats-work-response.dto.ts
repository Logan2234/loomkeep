import type { StatsDomain } from "@loomkeep/shared/contracts";

export class StatsWorkResponseDto {
  domain!: StatsDomain;
  title!: string;
  imageUrl!: string | null;
  rating!: number | null;
  href!: string;
}
