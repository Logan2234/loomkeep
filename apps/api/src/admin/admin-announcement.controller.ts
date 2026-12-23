import {
  Body,
  Controller,
  Delete,
  HttpCode,
  HttpStatus,
  Put,
} from "@nestjs/common";
import { ApiNoContentResponse, ApiOkResponse } from "@nestjs/swagger";
import { AdminOnly } from "../auth/decorators/admin-only.decorator";
import {
  PublicAnnouncementResponseDto,
  UpdateAnnouncementRequestDto,
} from "../instance-settings/dto/announcement.dto";
import { InstanceAnnouncementService } from "../instance-settings/instance-announcement.service";

/** The strip across the top of the site: read through `GET /announcement`. */
@AdminOnly()
@Controller("admin/announcement")
export class AdminAnnouncementController {
  constructor(private readonly announcement: InstanceAnnouncementService) {}

  @Put()
  @ApiOkResponse({ type: PublicAnnouncementResponseDto })
  set(
    @Body() body: UpdateAnnouncementRequestDto,
  ): Promise<PublicAnnouncementResponseDto> {
    return this.announcement.set(body);
  }

  @Delete()
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiNoContentResponse()
  clear(): Promise<void> {
    return this.announcement.clear();
  }
}
