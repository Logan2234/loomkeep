import { type InstanceSurveyState } from "@loomkeep/shared/contracts";
import { DAY_MS } from "../common/date.util";
import type { InstanceSurveyAnswersRequestDto } from "./dto/instance-survey-answers-request.dto";

/** Days after an instance first knew of the survey before it is offered. */
const INSTANCE_SURVEY_DELAY_DAYS = 3;

interface SurveyRow {
  createdAt: Date;
  shownAt: Date | null;
  dismissedAt: Date | null;
  answeredAt: Date | null;
}

export function surveyState(row: SurveyRow, now: Date): InstanceSurveyState {
  if (row.answeredAt) return "none";
  if (row.dismissedAt) return "link";
  if (row.shownAt) return "row";

  return now.getTime() - row.createdAt.getTime() >=
    INSTANCE_SURVEY_DELAY_DAYS * DAY_MS
    ? "modal"
    : "none";
}

/** Trimmed free text and normalized address: what is kept, and sent. */
export function cleanAnswers(
  answers: InstanceSurveyAnswersRequestDto,
): InstanceSurveyAnswersRequestDto {
  return {
    ...answers,
    missing: answers.missing?.trim() || undefined,
    email: answers.email?.trim().toLowerCase() || undefined,
  };
}

/** An address alone is no answer: the survey is about the instance. */
export function hasAnswer(answers: InstanceSurveyAnswersRequestDto): boolean {
  return Boolean(
    answers.audience ||
    answers.hosting ||
    answers.source ||
    answers.reasons?.length ||
    answers.media?.length ||
    answers.previousTools?.length ||
    answers.missing,
  );
}
