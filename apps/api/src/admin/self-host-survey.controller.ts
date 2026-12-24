import { ErrorCode } from "@loomkeep/shared/catalog";
import { Body, Controller, HttpCode, HttpStatus, Post } from "@nestjs/common";
import { ApiNoContentResponse } from "@nestjs/swagger";
import { Throttle } from "@nestjs/throttler";
import { Public } from "../auth/decorators/public.decorator";
import { AppException } from "../common/app.exception";
import { HOUR_MS } from "../common/date.util";
import { InstanceSurveyReceiveRequestDto } from "./dto/instance-survey-answers-request.dto";
import { SelfHostSurveyService } from "./self-host-survey.service";

/**
 * Where a self-hosted instance's survey answers land (InstanceSurveyService's
 * INSTANCE_SURVEY_URL): a permanent contract, since every released version
 * keeps calling it. Nothing about the caller is kept, not even in the logs
 * (logger.config.ts, docker/Caddyfile).
 */
@Public()
@Controller("instances")
export class SelfHostSurveyController {
  constructor(private readonly surveys: SelfHostSurveyService) {}

  // Answered once per instance: the budget only keeps one address from
  // filling the table.
  @Throttle({ default: { limit: 5, ttl: HOUR_MS } })
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiNoContentResponse()
  @Post("survey")
  async receive(@Body() dto: InstanceSurveyReceiveRequestDto): Promise<void> {
    // 404 like SocialFeatureGuard: a self-host doesn't advertise the route.
    if (!this.surveys.isReceiver()) {
      throw new AppException(
        HttpStatus.NOT_FOUND,
        ErrorCode.AdminSurveysNotReceived,
      );
    }

    await this.surveys.record(dto);
  }
}
