import type { GameSource, ReleaseDatePrecision } from "@loomkeep/shared/enums";
import type { ProviderExternalId } from "../../common/provider-external-id";
import type { CreatorRefResponseDto } from "../../media/dto/creator-ref-response.dto";
import type { RatingResponseDto } from "../../media/dto/rating-response.dto";
import type {
  GameLanguageResponseDto,
  GameStoreLinkResponseDto,
} from "../dto/game-detail-response.dto";
import type {
  GameAddonResponseDto,
  GameVersionResponseDto,
} from "../dto/game-related-response.dto";
import type { GameSagaMemberResponseDto } from "../dto/game-saga-response.dto";
import type { GameSearchResultResponseDto } from "../dto/game-search-response.dto";
import type { GameSummaryResponseDto } from "../dto/game-summary-response.dto";
import type { GameTimeToBeatResponseDto } from "../dto/game-time-to-beat-response.dto";

/** Everything a provider knows about one game, in canonical form. */
export interface ProviderGameDetails {
  summary: GameSummaryResponseDto;
  overview: string | null;
  backdropUrl: string | null;
  /** Screenshot gallery (IGDB), for the detail page's lightbox carousel. */
  screenshots: string[];
  genres: string[];
  platforms: string[];
  /** The first day of the release's period; null when undated. */
  releaseDate: string | null;
  releaseDatePrecision: ReleaseDatePrecision | null;
  website: string | null;
  stores: GameStoreLinkResponseDto[];
  languages: GameLanguageResponseDto[];
  similarGames: GameSummaryResponseDto[];
  developers: string[];
  publishers: string[];
  developerRefs: CreatorRefResponseDto[];
  publisherRefs: CreatorRefResponseDto[];
  gameModes: string[];
  playerPerspectives: string[];
  /** Other games from the same franchise(s), excluding this one. */
  franchiseGames: GameSummaryResponseDto[];
  /** Name of the first franchise this game belongs to, when known. */
  franchiseName: string | null;
  addons: GameAddonResponseDto[];
  otherVersions: GameVersionResponseDto[];
  franchiseRefs: CreatorRefResponseDto[];
  /** IGDB's own user rating + critic aggregate, when known. */
  ratings: RatingResponseDto[];
  externalIds: ProviderExternalId<GameSource>[];
  /** Deeper narrative summary, distinct from `overview`, when IGDB has one. */
  storyline: string | null;
  /** YouTube video id for a trailer, when IGDB lists one. */
  trailerVideoId: string | null;
  /** Age rating badge images (ESRB/PEGI/…), when IGDB has classified the game. */
  ageRatingImageUrls: string[];
  /** Multiplayer modes beyond the generic `gameModes` (co-op, split screen…). */
  multiplayerModes: string[];
  /** Average times to beat; null below the submission threshold. */
  timeToBeat: GameTimeToBeatResponseDto | null;
}

/** A series kept to its main games, in release order. */
export interface ProviderGameSaga {
  /** "IGDB:<collection id>". */
  key: string;
  title: string;
  members: Omit<GameSagaMemberResponseDto, "status">[];
}

export interface GameCatalogProvider {
  readonly source: GameSource;
  search(query: string): Promise<GameSearchResultResponseDto[]>;
  getDetails(sourceId: string): Promise<ProviderGameDetails>;
}
