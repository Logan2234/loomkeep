import { FeatureFlag } from "@loomkeep/shared/catalog";
import { Controller, Get } from "@nestjs/common";
import { ApiOkResponse } from "@nestjs/swagger";
import type { JwtPayload } from "../auth/decorators/current-user.decorator";
import { CurrentUser } from "../auth/decorators/current-user.decorator";
import { MyFeatureFlagsResponseDto } from "./dto/my-feature-flags-response.dto";
import { FeatureFlagsService } from "./feature-flags.service";

@Controller("feature-flags")
export class FeatureFlagsController {
  constructor(private readonly flags: FeatureFlagsService) {}

  /**
   * The flags targeting some accounts, evaluated for this one. Only the
   * answer leaves the API: the emails listed on the flag must not reach a
   * browser, which is why they are a strategy constraint and never a variant
   * payload (Unleash's public Frontend API returns those).
   */
  @Get("mine")
  @ApiOkResponse({ type: MyFeatureFlagsResponseDto })
  getMine(@CurrentUser() payload: JwtPayload): MyFeatureFlagsResponseDto {
    return {
      uiV2: this.flags.isEnabled(FeatureFlag.UI_V2, false, {
        userId: payload.sub,
        // Unleash compares the listed emails case-sensitively.
        email: payload.email.toLowerCase(),
      }),
    };
  }
}
