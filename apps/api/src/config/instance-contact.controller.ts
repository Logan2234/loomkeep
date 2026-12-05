import { Controller, Get } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { ApiOkResponse } from "@nestjs/swagger";
import { instanceSetting } from "../instance-settings/instance-settings.store";
import { InstanceContactResponseDto } from "./dto/instance-contact-response.dto";

// Behind sign-in, unlike /config: an operator's address stays off the pages
// robots read.
@Controller("instance-contact")
export class InstanceContactController {
  constructor(private readonly config: ConfigService) {}

  @Get()
  @ApiOkResponse({ type: InstanceContactResponseDto })
  get(): InstanceContactResponseDto {
    return { email: instanceSetting(this.config, "supportEmail") };
  }
}
