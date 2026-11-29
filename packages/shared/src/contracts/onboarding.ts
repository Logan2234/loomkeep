/**
 * The "Première séance" gamified checklist is separate from
 * the mandatory first-run `OnboardingWizard` (domains/theme/notifications):
 * this one is a discreet, non-blocking checklist that rewards a tour of the
 * app's core actions at the user's own pace, once the wizard is closed.
 *
 * Steps are locked in a fixed order: a
 * step becomes actionable only once every step before it is done or
 * skipped, though later steps stay visible at reduced opacity rather than
 * hidden. `create_list`/`comment` only apply when `SOCIAL_ENABLED` — see
 * `OnboardingService`.
 */
export const ONBOARDING_STEP_KEYS = [
  "add_title",
  "mark_complete",
  "rate",
  "complete_profile",
  "import",
  "create_list",
  "comment",
] as const;

export type OnboardingStepKey = (typeof ONBOARDING_STEP_KEYS)[number];

/** Steps that only make sense — and only ever get offered — when `SOCIAL_ENABLED`. */
export const ONBOARDING_SOCIAL_STEPS: OnboardingStepKey[] = [
  "create_list",
  "comment",
];
