import type { ProfileAccess } from "@loomkeep/shared/enums";
import { VisibilitySettingItemResponseDto } from "./visibility-setting-item-response.dto";

/** The current user's privacy configuration (profile access + full matrix). */
export class VisibilitySettingsResponseDto {
  profileAccess!: ProfileAccess;

  /** Resolved for every domain × facet, defaults included. */
  settings!: VisibilitySettingItemResponseDto[];
}
