import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Post,
} from "@nestjs/common";
import { ApiNoContentResponse, ApiOkResponse } from "@nestjs/swagger";
import { AdminOnly } from "../auth/decorators/admin-only.decorator";
import {
  CurrentUser,
  type JwtPayload,
} from "../auth/decorators/current-user.decorator";
import { InstanceSurveyAnswersRequestDto } from "./dto/instance-survey-answers-request.dto";
import { InstanceSurveyStateResponseDto } from "./dto/instance-survey-state-response.dto";
import { InstanceSurveyService } from "./instance-survey.service";

/** The "Thanks for hosting Loomkeep" survey, asked of a self-host's admins. */
@AdminOnly()
@Controller("admin/survey")
export class AdminInstanceSurveyController {
  constructor(private readonly survey: InstanceSurveyService) {}

  @Get()
  @ApiOkResponse({ type: InstanceSurveyStateResponseDto })
  state(): Promise<InstanceSurveyStateResponseDto> {
    return this.survey.state();
  }

  @Post("shown")
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiNoContentResponse()
  shown(): Promise<void> {
    return this.survey.markShown();
  }

  @Post("dismiss")
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiNoContentResponse()
  dismiss(): Promise<void> {
    return this.survey.dismiss();
  }

  @Post()
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiNoContentResponse()
  submit(
    @CurrentUser() admin: JwtPayload,
    @Body() answers: InstanceSurveyAnswersRequestDto,
  ): Promise<void> {
    return this.survey.submit(admin.sub, answers);
  }
}
