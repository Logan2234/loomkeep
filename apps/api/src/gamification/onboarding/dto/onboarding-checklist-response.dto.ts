import type { OnboardingStepKey } from "@loomkeep/shared/contracts";
import { ApiProperty } from "@nestjs/swagger";

// Not exported: nothing outside this file references it, and
// OnboardingChecklistResponseDto below only needs it as a type for
// @ApiProperty — exporting it would fail knip's unused-export check.
export class OnboardingStepResponseDto {
  @ApiProperty({
    enum: [
      "add_title",
      "mark_complete",
      "rate",
      "complete_profile",
      "import",
      "create_list",
      "comment",
    ],
  })
  key!: OnboardingStepKey;

  /** True once the underlying action has genuinely happened — re-derived live, never cached as an event. */
  done!: boolean;

  /** True once the user explicitly chose to move past this step. One-way: there is no "unskip". */
  skipped!: boolean;
}

export class OnboardingChecklistResponseDto {
  /** In display order — see `ONBOARDING_STEP_KEYS`. Empty when gamification is off. */
  @ApiProperty({ type: OnboardingStepResponseDto, isArray: true })
  steps!: OnboardingStepResponseDto[];

  /** True once every step is done or skipped. Drives the panel's own disappearance — there is no manual dismiss. */
  allDone!: boolean;
}
