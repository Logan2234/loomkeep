import { Controller, Get } from "@nestjs/common";
import { ApiOkResponse } from "@nestjs/swagger";
import { Public } from "../auth/decorators/public.decorator";
import { PublicAnnouncementResponseDto } from "../instance-settings/dto/announcement.dto";
import { InstanceAnnouncementService } from "../instance-settings/instance-announcement.service";

/**
 * The announcement strip, read by every visitor's page every few minutes: a
 * separate route from `GET /config`, which is read once at startup.
 */
@Public()
@Controller("announcement")
export class PublicAnnouncementController {
  constructor(private readonly announcement: InstanceAnnouncementService) {}

  @Get()
  @ApiOkResponse({ type: PublicAnnouncementResponseDto })
  get(): Promise<PublicAnnouncementResponseDto> {
    return this.announcement.get();
  }
}
