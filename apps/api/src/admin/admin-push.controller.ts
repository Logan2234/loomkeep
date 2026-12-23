import { Body, Controller, Get, Post, Query } from "@nestjs/common";
import { ApiCreatedResponse, ApiOkResponse } from "@nestjs/swagger";
import { AdminOnly } from "./admin-only.decorator";
import { AdminPushService } from "./admin-push.service";
import { AdminPushBroadcastResultResponseDto } from "./dto/admin-push-broadcast-response.dto";
import { AdminPushDeviceResponseDto } from "./dto/admin-push-device-response.dto";
import { AdminPushSendResultResponseDto } from "./dto/admin-push-send-response.dto";
import { AdminPushSummaryResponseDto } from "./dto/admin-push-summary-response.dto";
import { SendAdminBroadcastPushDto } from "./dto/send-admin-broadcast-push.dto";
import { SendAdminTestPushDto } from "./dto/send-admin-test-push.dto";

/** Push administration: per-account test sends and instance-wide broadcasts. */
@AdminOnly()
@Controller("admin/push")
export class AdminPushController {
  constructor(private readonly adminPush: AdminPushService) {}

  @Get("summary")
  @ApiOkResponse({ type: AdminPushSummaryResponseDto })
  getPushSummary(): Promise<AdminPushSummaryResponseDto> {
    return this.adminPush.summary();
  }

  @Get("devices")
  @ApiOkResponse({ type: AdminPushDeviceResponseDto, isArray: true })
  listPushDevices(
    @Query("email") email: string,
  ): Promise<AdminPushDeviceResponseDto[]> {
    return this.adminPush.devices(email);
  }

  @Post("test")
  @ApiCreatedResponse({ type: AdminPushSendResultResponseDto })
  sendAdminTestPush(
    @Body() dto: SendAdminTestPushDto,
  ): Promise<AdminPushSendResultResponseDto> {
    return this.adminPush.sendTest(dto);
  }

  @Post("broadcast")
  @ApiCreatedResponse({ type: AdminPushBroadcastResultResponseDto })
  broadcastAdminPush(
    @Body() dto: SendAdminBroadcastPushDto,
  ): Promise<AdminPushBroadcastResultResponseDto> {
    return this.adminPush.broadcast(dto);
  }
}
