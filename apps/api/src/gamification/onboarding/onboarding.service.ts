import { ErrorCode } from "@loomkeep/shared/catalog";
import {
  ONBOARDING_STEP_KEYS,
  type OnboardingStepKey,
} from "@loomkeep/shared/contracts";
import { HttpStatus, Injectable } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { AppException } from "../../common/app.exception";
import { isGamificationEnabled } from "../../instance-settings/gamification.config";
import { isSocialEnabled } from "../../instance-settings/social.config";
import { PrismaService } from "../../prisma/prisma.service";
import {
  markGamifiedOnboardingCompleted,
  saveSkippedOnboardingSteps,
} from "../../users/user-onboarding.writer";
import { AchievementService } from "../achievements/achievement.service";
import type { OnboardingChecklistResponseDto } from "./dto/onboarding-checklist-response.dto";
import { computeOnboardingDoneMap } from "./onboarding.util";

/** Steps that only make sense — and only ever get offered — when `SOCIAL_ENABLED`. */
const ONBOARDING_SOCIAL_STEPS: OnboardingStepKey[] = ["create_list", "comment"];

const COMPLETION_ACHIEVEMENT_KEY = "premiere_seance";

/**
 * "Première séance" is a discreet, self-paced checklist of first actions
 * — separate from the mandatory first-run `OnboardingWizard` (settings, not
 * a tour of the app). No step grants XP on its own; the only reward is `premiere_seance`
 * (achievements/registry.ts), unlocked once every applicable step is done
 * or skipped.
 */
@Injectable()
export class OnboardingService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
    private readonly achievements: AchievementService,
  ) {}

  async getChecklist(userId: string): Promise<OnboardingChecklistResponseDto> {
    if (!isGamificationEnabled(this.config)) {
      return { steps: [], allDone: true };
    }

    // No row yet: nothing skipped, nothing completed.
    const row = await this.prisma.userOnboarding.findUnique({
      where: { userId },
      select: { skippedSteps: true, gamifiedCompletedAt: true },
    });
    const user = {
      skippedSteps: row?.skippedSteps ?? [],
      gamifiedCompletedAt: row?.gamifiedCompletedAt ?? null,
    };

    // Already finished — served as a stable fact independent of the
    // achievement catalogue (see the schema's note on this field), so a
    // future rework of the checklist's steps never re-proposes it.
    if (user.gamifiedCompletedAt) {
      return { steps: [], allDone: true };
    }

    const socialEnabled = isSocialEnabled(this.config);
    const applicableKeys = ONBOARDING_STEP_KEYS.filter(
      (key) => socialEnabled || !ONBOARDING_SOCIAL_STEPS.includes(key),
    );

    // A social step that never even applies on this deployment is treated as
    // skipped, persisted once — the same fact `checkPremiereSeance` reads, so
    // the achievement needs no separate feature-flag awareness.
    const inapplicable = ONBOARDING_STEP_KEYS.filter(
      (key) =>
        ONBOARDING_SOCIAL_STEPS.includes(key) &&
        !socialEnabled &&
        !user.skippedSteps.includes(key),
    );
    const skipped = inapplicable.length
      ? await this.appendSkipped(userId, user.skippedSteps, inapplicable)
      : user.skippedSteps;

    const doneMap = await computeOnboardingDoneMap(this.prisma, userId);
    const steps = applicableKeys.map((key) => ({
      key,
      done: doneMap[key],
      skipped: skipped.includes(key),
    }));
    const allDone = steps.every((s) => s.done || s.skipped);

    if (allDone) {
      await markGamifiedOnboardingCompleted(this.prisma, userId);
      await this.achievements.evaluate(userId, [COMPLETION_ACHIEVEMENT_KEY]);
    }

    return { steps, allDone };
  }

  /** One-way: skipping is a deliberate move-past, there is no "unskip". */
  async skip(
    userId: string,
    key: string,
  ): Promise<OnboardingChecklistResponseDto> {
    if (!ONBOARDING_STEP_KEYS.includes(key as OnboardingStepKey)) {
      throw new AppException(HttpStatus.BAD_REQUEST, ErrorCode.InvalidParam);
    }

    const row = await this.prisma.userOnboarding.findUnique({
      where: { userId },
      select: { skippedSteps: true },
    });
    const user = { skippedSteps: row?.skippedSteps ?? [] };

    if (!user.skippedSteps.includes(key)) {
      await this.appendSkipped(userId, user.skippedSteps, [
        key as OnboardingStepKey,
      ]);
    }

    return this.getChecklist(userId);
  }

  private async appendSkipped(
    userId: string,
    current: string[],
    additions: OnboardingStepKey[],
  ): Promise<string[]> {
    const next = [...current, ...additions];
    await saveSkippedOnboardingSteps(this.prisma, userId, next);
    return next;
  }
}
