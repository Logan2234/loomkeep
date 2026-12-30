import {
  GAME_PLATFORM_MAX_LENGTH,
  LOAN_FILTERS,
  MUSIC_ALBUM_TYPES,
  PODCAST_BACKLOG_FILTERS,
  SAVED_VIEW_LIMITS,
  SORT_ORDERS,
  type LoanFilter,
  type MusicAlbumType,
  type PodcastBacklogFilter,
  type SortOrder,
} from "@loomkeep/shared/contracts";
import { MediaType, OwnershipStatus } from "@loomkeep/shared/enums";
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsOptional,
  IsString,
  MaxLength,
} from "class-validator";

// Generous bounds: the status and sort keys themselves are checked against
// the view's domain by the service, or ignored by its list.
const KEY_LENGTH = 32;
const MAX_STATUSES = 10;
const MAX_PLATFORMS = 20;

/** A library page's filters and order, as its address carries them. */
export class SavedViewFiltersBody {
  @IsOptional()
  @IsString()
  @MaxLength(SAVED_VIEW_LIMITS.queryLength)
  q?: string;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(MAX_STATUSES)
  @IsString({ each: true })
  @MaxLength(KEY_LENGTH, { each: true })
  statuses?: string[];

  @IsOptional()
  @IsBoolean()
  favorite?: boolean;

  /** Only the works lent out, or borrowed and to give back. */
  @IsOptional()
  @IsIn(LOAN_FILTERS)
  loan?: LoanFilter;

  /** The possession statuses kept, NONE being the unset one. */
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(Object.values(OwnershipStatus).length)
  @IsIn(Object.values(OwnershipStatus), { each: true })
  ownership?: OwnershipStatus[];

  /** MEDIA only. */
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(Object.values(MediaType).length)
  @IsIn(Object.values(MediaType), { each: true })
  types?: MediaType[];

  /** GAMES only: the platforms played on. */
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(MAX_PLATFORMS)
  @IsString({ each: true })
  @MaxLength(GAME_PLATFORM_MAX_LENGTH, { each: true })
  platforms?: string[];

  /** MUSIC only: the release types kept (Album, EP, Single…). */
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(MUSIC_ALBUM_TYPES.length)
  @IsIn(MUSIC_ALBUM_TYPES, { each: true })
  albumTypes?: MusicAlbumType[];

  /** BOOKS only: books an edition of which anyone can read online for free. */
  @IsOptional()
  @IsBoolean()
  freeToRead?: boolean;

  /** PODCASTS only: shows with episodes waiting, or with none. */
  @IsOptional()
  @IsIn(PODCAST_BACKLOG_FILTERS)
  backlog?: PodcastBacklogFilter;

  /** MEDIA only: titles one of the user's streaming services includes. */
  @IsOptional()
  @IsBoolean()
  onMyServices?: boolean;

  @IsOptional()
  @IsString()
  @MaxLength(KEY_LENGTH)
  sort?: string;

  @IsOptional()
  @IsIn(SORT_ORDERS)
  order?: SortOrder;
}
