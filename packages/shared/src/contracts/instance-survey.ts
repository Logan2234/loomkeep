/** Days after an instance first knew of the survey before it is offered. */
export const INSTANCE_SURVEY_DELAY_DAYS = 3;

export const INSTANCE_SURVEY_MAX_LENGTH = {
  missing: 280,
  email: 254,
} as const;

/**
 * What the administrator is shown: nothing, the dialog (first time), a row in
 * "Needs attention" (the dialog was closed), or a quiet link (asked never to
 * be offered it again).
 */
export type InstanceSurveyState = "none" | "modal" | "row" | "link";
