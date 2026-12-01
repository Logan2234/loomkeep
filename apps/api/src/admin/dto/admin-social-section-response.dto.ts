import { ApiProperty } from "@nestjs/swagger";
import { AdminSocialStatsResponseDto } from "./admin-social-stats-response.dto";

// The social section is a 2-branch discriminated union (disabled vs
// enabled-with-full-stats) — same @ApiExtraModels + oneOf technique as
// auth/dto/login-response.dto.ts, composed in the controller.

export class DisabledSocialSectionResponseDto {
  @ApiProperty({ enum: [false] })
  enabled!: false;
}

export class EnabledSocialSectionResponseDto extends AdminSocialStatsResponseDto {
  @ApiProperty({ enum: [true] })
  enabled!: true;
}

/**
 * The section vanishes rather than 404s when SOCIAL_ENABLED is off: unlike a
 * social *route*, this is one block of an admin page that must keep rendering
 * its other sections, so the flag is data here, not a guard.
 */
export type AdminSocialSectionDto =
  DisabledSocialSectionResponseDto | EnabledSocialSectionResponseDto;
