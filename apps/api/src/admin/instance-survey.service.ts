import { ErrorCode } from "@loomkeep/shared/catalog";
import { HttpStatus, Injectable, Logger } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { AppException } from "../common/app.exception";
import { HTTP_TIMEOUT_MS } from "../common/http.util";
import { isHostedConfig } from "../instance-settings/instance-settings.store";
import { PrismaService } from "../prisma/prisma.service";
import type {
  InstanceSurveyAnswersRequestDto,
  InstanceSurveyReceiveRequestDto,
} from "./dto/instance-survey-answers-request.dto";
import type { InstanceSurveyStateResponseDto } from "./dto/instance-survey-state-response.dto";
import { cleanAnswers, hasAnswer, surveyState } from "./instance-survey.util";
import { UpdateCheckService } from "./update-check.service";

// Received by SelfHostSurveyController on the hosted instance, like the
// update check's ping: a permanent contract, since released versions call it.
export const INSTANCE_SURVEY_URL = "https://loomkeep.app/api/instances/survey";

/**
 * The "Thanks for hosting Loomkeep" survey of a self-hosted instance: asked
 * once of its administrators, answered once, sent only when they click.
 * loomkeep.app doesn't ask it (it receives the answers).
 */
@Injectable()
export class InstanceSurveyService {
  private readonly logger = new Logger(InstanceSurveyService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
    private readonly updateCheck: UpdateCheckService,
  ) {}

  async state(now = new Date()): Promise<InstanceSurveyStateResponseDto> {
    if (!this.offered()) return { state: "none" };

    return { state: surveyState(await this.row(), now) };
  }

  /** The dialog opened: from now on it only comes back as a row. */
  async markShown(now = new Date()): Promise<void> {
    if (!this.offered()) return;

    if (surveyState(await this.row(), now) !== "modal") return;

    await this.prisma.instanceSurvey.updateMany({
      where: { id: 1, shownAt: null },
      data: { shownAt: now },
    });
  }

  async dismiss(now = new Date()): Promise<void> {
    if (!this.offered()) return;

    await this.row();
    await this.prisma.instanceSurvey.updateMany({
      where: { id: 1, answeredAt: null, dismissedAt: null },
      data: { dismissedAt: now },
    });
  }

  async submit(
    userId: string,
    answers: InstanceSurveyAnswersRequestDto,
  ): Promise<void> {
    if (!this.offered()) {
      throw new AppException(
        HttpStatus.NOT_FOUND,
        ErrorCode.AdminSurveyUnavailable,
      );
    }

    const cleaned = cleanAnswers(answers);

    if (!hasAnswer(cleaned)) {
      throw new AppException(
        HttpStatus.BAD_REQUEST,
        ErrorCode.ValidationFailed,
      );
    }

    await this.row();
    // Claimed before sending, so that two clicks send once; given back if
    // the answers don't get through.
    const claimed = await this.prisma.instanceSurvey.updateMany({
      where: { id: 1, answeredAt: null },
      data: { answeredAt: new Date() },
    });

    if (claimed.count === 0) {
      throw new AppException(
        HttpStatus.CONFLICT,
        ErrorCode.AdminSurveyAlreadyAnswered,
      );
    }

    try {
      await this.send(userId, cleaned);
    } catch (err) {
      await this.prisma.instanceSurvey.update({
        where: { id: 1 },
        data: { answeredAt: null },
      });
      throw err;
    }
  }

  private offered(): boolean {
    return !isHostedConfig(this.config);
  }

  // Created the first time anything asks: that starts the wait.
  private row() {
    return this.prisma.instanceSurvey.upsert({
      where: { id: 1 },
      create: { id: 1 },
      update: {},
    });
  }

  private async send(
    userId: string,
    answers: InstanceSurveyAnswersRequestDto,
  ): Promise<void> {
    const [user, { currentVersion }] = await Promise.all([
      this.prisma.user.findUnique({
        where: { id: userId },
        select: { locale: true },
      }),
      this.updateCheck.status(),
    ]);

    try {
      const response = await fetch(INSTANCE_SURVEY_URL, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          ...answers,
          version: currentVersion,
          locale: user?.locale,
        } satisfies InstanceSurveyReceiveRequestDto),
        signal: AbortSignal.timeout(HTTP_TIMEOUT_MS),
      });

      if (!response.ok) throw new Error(`HTTP ${response.status}`);
    } catch (err) {
      this.logger.warn(
        `Survey not sent: ${err instanceof Error ? err.message : "unknown error"}`,
      );
      throw new AppException(
        HttpStatus.BAD_GATEWAY,
        ErrorCode.AdminSurveyNotSent,
      );
    }
  }
}
