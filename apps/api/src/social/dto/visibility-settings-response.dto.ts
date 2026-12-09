import {
  type ProfileAccess,
  ProfilePreviewAudience,
} from "@loomkeep/shared/enums";
import { ApiProperty } from "@nestjs/swagger";
import { VisibilitySettingItemResponseDto } from "./visibility-setting-item-response.dto";

/** The current user's privacy configuration (profile access + full matrix). */
export class VisibilitySettingsResponseDto {
  profileAccess!: ProfileAccess;

  /** Resolved for every domain × facet, defaults included. */
  settings!: VisibilitySettingItemResponseDto[];

  /**
   * The audiences the user can preview their profile as: only those whose
   * view differs, none for a Figurant.
   */
  @ApiProperty({ enum: ProfilePreviewAudience, isArray: true })
  previewAudiences!: ProfilePreviewAudience[];
}
