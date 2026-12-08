import { ApiProperty } from "@nestjs/swagger";

/** The search page's discovery shelves, in display order. */
export const DISCOVER_SHELVES = [
  "new",
  "popular",
  "cinema",
  "trending",
] as const;
export type DiscoverShelf = (typeof DISCOVER_SHELVES)[number];

/** Which discovery shelves the user gets, and for which country. */
export class DiscoverResponseDto {
  /** ISO 3166-1 code of the country whose offers and cinemas count. */
  region!: string;

  /**
   * Whether one of the user's services is listed in that country: without
   * one, only the cinema and trending shelves.
   */
  hasServices!: boolean;

  @ApiProperty({ enum: DISCOVER_SHELVES, isArray: true })
  shelves!: DiscoverShelf[];
}
