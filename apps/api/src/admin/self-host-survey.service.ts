import { Injectable } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { sinceDaysAgo } from "../common/date.util";
import { isHostedConfig } from "../instance-settings/instance-settings.store";
import { PrismaService } from "../prisma/prisma.service";
import type { AdminSelfHostSurveyResponseDto } from "./dto/admin-self-host-survey-response.dto";
import type { InstanceSurveyReceiveRequestDto } from "./dto/instance-survey-answers-request.dto";
import { cleanAnswers } from "./instance-survey.util";
import { summarizeSurvey } from "./self-host-survey.util";

// Disclosed in apps/docs (self-hosting/telemetry) and the privacy policy:
// change all together.
const CONTACT_RETENTION_DAYS = 365;

/**
 * The receiving end of InstanceSurveyService on the hosted instance. The
 * answers and the address are stored apart, with no instance id and no date
 * finer than the day, so that neither says which instance sent the other.
 */
@Injectable()
export class SelfHostSurveyService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
  ) {}

  isReceiver(): boolean {
    return isHostedConfig(this.config);
  }

  async record(dto: InstanceSurveyReceiveRequestDto): Promise<void> {
    const { email, missing, ...answers } = cleanAnswers(dto);

    // Purged here rather than by a job of its own, which every self-host
    // would list in Admin › Jobs for a table only the hosted instance fills.
    await this.prisma.$transaction([
      this.prisma.selfHostSurveyResponse.create({
        data: {
          audience: answers.audience ?? null,
          hosting: answers.hosting ?? null,
          source: answers.source ?? null,
          reasons: answers.reasons ?? [],
          media: answers.media ?? [],
          previousTools: answers.previousTools ?? [],
          missing: missing ?? null,
          version: dto.version,
          locale: dto.locale ?? null,
        },
      }),
      ...(email
        ? [
            this.prisma.selfHostSurveyContact.upsert({
              where: { email },
              create: { email },
              update: {},
            }),
          ]
        : []),
      this.prisma.selfHostSurveyContact.deleteMany({
        where: {
          day: { lt: sinceDaysAgo(new Date(), CONTACT_RETENTION_DAYS) },
        },
      }),
    ]);
  }

  async summary(): Promise<AdminSelfHostSurveyResponseDto | null> {
    if (!this.isReceiver()) return null;

    const [rows, contacts] = await Promise.all([
      this.prisma.selfHostSurveyResponse.findMany(),
      this.prisma.selfHostSurveyContact.findMany({
        select: { day: true, email: true },
      }),
    ]);

    return summarizeSurvey(rows, contacts);
  }
}
