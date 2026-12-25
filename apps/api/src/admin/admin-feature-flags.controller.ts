import { Body, Controller, Get, Put } from "@nestjs/common";
import { ApiOkResponse } from "@nestjs/swagger";
import { AdminOnly } from "../auth/decorators/admin-only.decorator";
import { RequireRecentAuth } from "../auth/recent-auth.guard";
import { InstanceSettingsService } from "../instance-settings/instance-settings.service";
import { FeatureFlagsDto } from "./dto/feature-flags.dto";

/** Temporary rollout flags (docs/adr/0009-in-app-feature-flags.md). */
@AdminOnly()
@Controller("admin/feature-flags")
export class AdminFeatureFlagsController {
  constructor(private readonly settings: InstanceSettingsService) {}

  @Get()
  @ApiOkResponse({ type: FeatureFlagsDto })
  async get(): Promise<FeatureFlagsDto> {
    return { uiV2Emails: await this.settings.uiV2Emails() };
  }

  @RequireRecentAuth()
  @Put()
  @ApiOkResponse({ type: FeatureFlagsDto })
  async update(@Body() body: FeatureFlagsDto): Promise<FeatureFlagsDto> {
    return {
      uiV2Emails: await this.settings.setUiV2Emails(body.uiV2Emails),
    };
  }
}
