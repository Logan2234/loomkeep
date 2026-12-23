import {
  GAME_PLATFORM_MAX_LENGTH,
  LOAN_FILTERS,
  MUSIC_ALBUM_TYPES,
  SAVED_VIEW_DOMAINS,
  SAVED_VIEW_LIMITS,
  SORT_ORDERS,
  type LoanFilter,
  type MusicAlbumType,
  type SavedViewDomain,
  type SortOrder,
} from "@loomkeep/shared/contracts";
import { MediaType } from "@loomkeep/shared/enums";
import { ApiProperty } from "@nestjs/swagger";
import { Type } from "class-transformer";
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsObject,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
  ValidateNested,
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
