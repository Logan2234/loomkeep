import {
  type Domain,
  Domain as DomainEnum,
  type ProfileAccess,
  ProfileAccess as ProfileAccessEnum,
  type VisibilityAudience,
  VisibilityAudience as VisibilityAudienceEnum,
  type VisibilityFacet,
  VisibilityFacet as VisibilityFacetEnum,
} from "@loomkeep/shared/enums";
import { Type } from "class-transformer";
import {
  IsArray,
  IsBoolean,
  IsIn,
  IsOptional,
  ValidateNested,
} from "class-validator";

class VisibilitySettingItem {
  @IsIn(Object.values(DomainEnum))
  domain!: Domain;

  @IsIn(Object.values(VisibilityFacetEnum))
  facet!: VisibilityFacet;

  @IsIn(Object.values(VisibilityAudienceEnum))
  audience!: VisibilityAudience;
}

/** Partial update of the privacy configuration. */
export class UpdateVisibilitySettingsBody {
  @IsOptional()
  @IsIn(Object.values(ProfileAccessEnum))
  profileAccess?: ProfileAccess;

  /** Off: only friends find the account in the member search. */
  @IsOptional()
  @IsBoolean()
  discoverable?: boolean;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => VisibilitySettingItem)
  settings?: VisibilitySettingItem[];
}
