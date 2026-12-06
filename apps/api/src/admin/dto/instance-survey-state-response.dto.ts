import type { InstanceSurveyState } from "@loomkeep/shared/contracts";

export class InstanceSurveyStateResponseDto {
  /** What the administrator is shown of the "Thanks for hosting" survey. */
  state!: InstanceSurveyState;
}
