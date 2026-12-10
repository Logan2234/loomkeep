import { GAME_STORES, type GameStore } from "@loomkeep/shared/contracts";
import type { ReleaseDatePrecision } from "@loomkeep/shared/enums";
import { GameSource } from "@loomkeep/shared/enums";
import { ApiProperty } from "@nestjs/swagger";
import { CreatorRefResponseDto } from "../../media/dto/creator-ref-response.dto";
import { RatingResponseDto } from "../../media/dto/rating-response.dto";
import { GameEntryResponseDto } from "./game-entry-response.dto";
import {
  GameAddonResponseDto,
  GameVersionResponseDto,
} from "./game-related-response.dto";
import { GameSummaryResponseDto } from "./game-summary-response.dto";
import { GameTimeToBeatResponseDto } from "./game-time-to-beat-response.dto";

export class GameStoreLinkResponseDto {
  @ApiProperty({ enum: GAME_STORES })
  store!: GameStore;

  url!: string;
}

/** One language IGDB lists for a game, and what it covers. */
export class GameLanguageResponseDto {
  /** BCP 47, as IGDB names it ("fr-FR", "pt-BR"). */
  locale!: string;
  interface!: boolean;
  subtitles!: boolean;
  audio!: boolean;
}

/** A franchise a game belongs to, linkable to its page, with its other games. */
export class GameFranchiseResponseDto extends CreatorRefResponseDto {
  /** Its other games with a page of their own, most rated first, at most 20. */
  games!: GameSummaryResponseDto[];
}

export class GameDetailResponseDto {
  // See game-summary-response.dto.ts: single-member enum, needs an explicit hint.
  @ApiProperty({ enum: GameSource })
  source!: GameSource;

  sourceId!: string;
  title!: string;
  year!: number | null;
  coverUrl!: string | null;
  isAdult!: boolean;
  overview!: string | null;

  /** Wide artwork/screenshot for the detail header, when available. */
  backdropUrl!: string | null;

  /** Screenshot gallery, for the detail page's lightbox carousel. */
  screenshots!: string[];
  genres!: string[];
  platforms!: string[];

  /**
   * ISO first-release date, the first day of its period when `releaseDatePrecision`
   * isn't DAY; null when the source has none or the game is announced undated.
   */
  releaseDate!: string | null;

  /** Null when the source dates no release at all. */
  releaseDatePrecision!: ReleaseDatePrecision | null;

  /** Not out yet: tracking waits for the release. */
  upcoming!: boolean;

  /** Official website of the game, when the source exposes one. */
  website!: string | null;

  /** Where to buy or play it, among the stores IGDB links to. */
  stores!: GameStoreLinkResponseDto[];

  /** The languages it supports, from IGDB; empty when IGDB lists none. */
  languages!: GameLanguageResponseDto[];

  /** IGDB's own "similar games" recommendations, capped to a handful. */
  similarGames!: GameSummaryResponseDto[];
  developers!: string[];
  publishers!: string[];

  /** The same companies as `developers`, linkable to their page. */
  developerRefs!: CreatorRefResponseDto[];

  /** The same companies as `publishers`, linkable to their page. */
  publisherRefs!: CreatorRefResponseDto[];

  /** Solo/coop/multiplayer… */
  gameModes!: string[];

  /** First/third person, VR… */
  playerPerspectives!: string[];

  /** Its expansions, DLCs and packs, which have no page of their own. */
  addons!: GameAddonResponseDto[];

  /** Its original, remakes, remasters and standalone expansions. */
  otherVersions!: GameVersionResponseDto[];

  /** Every franchise the game belongs to, with its other games. */
  franchises!: GameFranchiseResponseDto[];

  /** IGDB's own user rating + critic aggregate, when known. */
  ratings!: RatingResponseDto[];

  /** Deeper narrative summary, distinct from `overview`, when IGDB has one. */
  storyline!: string | null;

  /** YouTube video id for a trailer, when IGDB lists one. */
  trailerVideoId!: string | null;

  /** Age rating badge images (ESRB/PEGI/…), when IGDB has classified the game. */
  ageRatingImageUrls!: string[];

  /** Multiplayer modes beyond the generic `gameModes` (co-op, split screen…). */
  multiplayerModes!: string[];

  /** Null when the source has too few player submissions. */
  timeToBeat!: GameTimeToBeatResponseDto | null;

  /** Cached work id when a public discussion can exist; null for a live-only item. */
  commentTargetId!: string | null;
  entry!: GameEntryResponseDto | null;
}

/** A game page's first paint, from the stored row (see StoredBookDetailResponseDto). */
export class StoredGameDetailResponseDto {
  detail!: GameDetailResponseDto | null;
}

/** A game's catalogue details, before the player's library state is added. */
export type GameDetails = Omit<
  GameDetailResponseDto,
  "commentTargetId" | "entry"
>;
