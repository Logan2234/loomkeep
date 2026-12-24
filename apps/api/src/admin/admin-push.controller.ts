import { Body, Controller, Get, Post, Query } from "@nestjs/common";
import { ApiCreatedResponse, ApiOkResponse } from "@nestjs/swagger";
import { AdminOnly } from "../auth/decorators/admin-only.decorator";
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

  /** Instance-wide push reach, for the header of the Communications "Push" tab. */
  @Get("summary")
  @ApiOkResponse({ type: AdminPushSummaryResponseDto })
  getPushSummary(): Promise<AdminPushSummaryResponseDto> {
    return this.adminPush.summary();
  }

  /** Devices the account matching `email` has an active push subscription on. */
  @Get("devices")
  @ApiOkResponse({ type: AdminPushDeviceResponseDto, isArray: true })
  listPushDevices(
    @Query("email") email: string,
  ): Promise<AdminPushDeviceResponseDto[]> {
    return this.adminPush.devices(email);
  }

  /** Sends an alert's sample (`type`) or a custom push to every device of one account. */
  @Post("test")
  @ApiCreatedResponse({ type: AdminPushSendResultResponseDto })
  sendAdminTestPush(
    @Body() dto: SendAdminTestPushDto,
  ): Promise<AdminPushSendResultResponseDto> {
    return this.adminPush.sendTest(dto);
  }

  /** Sends one push to every device subscribed on the instance, across every account. */
  @Post("broadcast")
  @ApiCreatedResponse({ type: AdminPushBroadcastResultResponseDto })
  broadcastAdminPush(
    @Body() dto: SendAdminBroadcastPushDto,
  ): Promise<AdminPushBroadcastResultResponseDto> {
    return this.adminPush.broadcast(dto);
  }
}
