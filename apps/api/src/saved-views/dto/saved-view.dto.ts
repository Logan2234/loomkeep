import {
  LOAN_FILTERS,
  MUSIC_ALBUM_TYPES,
  PODCAST_BACKLOG_FILTERS,
  SAVED_VIEW_DOMAINS,
  SAVED_VIEW_LIMITS,
  type LoanFilter,
  type MusicAlbumType,
  type PodcastBacklogFilter,
  type SavedViewDomain,
  type SortOrder,
} from "@loomkeep/shared/contracts";
import { MediaType, OwnershipStatus } from "@loomkeep/shared/enums";
import { ApiProperty } from "@nestjs/swagger";
import { Type } from "class-transformer";
import {
  IsIn,
  IsObject,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
  ValidateNested,
} from "class-validator";
import { SavedViewFiltersBody } from "../../work/dto/saved-view-filters.dto";

export class CreateSavedViewBody {
  @IsString()
  @MinLength(1)
  @MaxLength(SAVED_VIEW_LIMITS.nameLength)
  name!: string;

  @IsIn(SAVED_VIEW_DOMAINS)
  domain!: SavedViewDomain;

  @IsObject()
  @ValidateNested()
  @Type(() => SavedViewFiltersBody)
  filters!: SavedViewFiltersBody;
}

export class UpdateSavedViewBody {
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(SAVED_VIEW_LIMITS.nameLength)
  name?: string;

  @IsOptional()
  @IsObject()
  @ValidateNested()
  @Type(() => SavedViewFiltersBody)
  filters?: SavedViewFiltersBody;
}

/** A library page's filters and order, as its address carries them. */
export class SavedViewFiltersResponseDto {
  /**
   * Text search.
   * @example "dune"
   */
  q?: string;

  /**
   * The domain's own statuses kept.
   * @example ["WATCHING", "PLANNED"]
   */
  statuses?: string[];

  /**
   * Only favourites.
   * @example true
   */
  favorite?: boolean;

  /**
   * Only the works lent out, or borrowed and to give back.
   * @example "LENT"
   */
  @ApiProperty({ enum: LOAN_FILTERS, required: false })
  loan?: LoanFilter;

  /**
   * The possession statuses kept, NONE being the unset one.
   * @example ["PHYSICAL"]
   */
  @ApiProperty({
    enum: Object.values(OwnershipStatus),
    isArray: true,
    required: false,
  })
  ownership?: OwnershipStatus[];

  /**
   * Video types kept.
   * @example ["SERIES"]
   */
  types?: MediaType[];

  /**
   * Game platforms kept.
   * @example ["Nintendo Switch"]
   */
  platforms?: string[];

  /**
   * Album release types kept.
   * @example ["EP"]
   */
  @ApiProperty({ enum: MUSIC_ALBUM_TYPES, isArray: true, required: false })
  albumTypes?: MusicAlbumType[];

  /**
   * Only books anyone can read online for free.
   * @example true
   */
  freeToRead?: boolean;

  /**
   * Only the podcasts with episodes waiting, or the followed ones with none.
   * @example "LATE"
   */
  @ApiProperty({ enum: PODCAST_BACKLOG_FILTERS, required: false })
  backlog?: PodcastBacklogFilter;

  /**
   * Only titles one of the user's streaming services includes.
   * @example true
   */
  onMyServices?: boolean;

  /**
   * The list's sort key.
   * @example "recent"
   */
  sort?: string;

  /**
   * Ascending or descending.
   * @example "desc"
   */
  order?: SortOrder;
}

export class SavedViewResponseDto {
  /**
   * The view's id.
   * @example "cm1q2w3e4r5t6y7u8i9o0p1a"
   */
  id!: string;

  /**
   * The view's name.
   * @example "Comfort shows"
   */
  name!: string;

  /**
   * The library the view filters.
   * @example "MEDIA"
   */
  domain!: SavedViewDomain;

  /** The filters it saves. */
  filters!: SavedViewFiltersResponseDto;

  /**
   * When it was created.
   * @example "2026-03-14T09:26:53.000Z"
   */
  createdAt!: string;

  /**
   * When it last changed.
   * @example "2026-09-30T21:00:00.000Z"
   */
  updatedAt!: string;
}
