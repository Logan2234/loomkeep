import { m } from "#lib/paraglide/messages.js";
import {
  AcquisitionSource,
  SurveyAudience,
  SurveyHosting,
  SurveyMedia,
  SurveyPreviousTool,
  SurveyReason,
} from "@loomkeep/shared/enums";
import { ACQUISITION_SOURCE_LABELS } from "./acquisition-sources";

export const SURVEY_AUDIENCE_LABELS: Record<SurveyAudience, () => string> = {
  SELF: () => m.admin_survey_audience_self(),
  FAMILY: () => m.admin_survey_audience_family(),
  FRIENDS: () => m.admin_survey_audience_friends(),
  COMMUNITY: () => m.admin_survey_audience_community(),
};

export const SURVEY_HOSTING_LABELS: Record<SurveyHosting, () => string> = {
  NAS: () => m.admin_survey_hosting_nas(),
  RASPBERRY_PI: () => m.admin_survey_hosting_raspberry_pi(),
  HOME_SERVER: () => m.admin_survey_hosting_home_server(),
  VPS: () => m.admin_survey_hosting_vps(),
  OTHER: () => m.common_other(),
};

export const SURVEY_REASON_LABELS: Record<SurveyReason, () => string> = {
  PRIVACY: () => m.admin_survey_reason_privacy(),
  OWN_DATA: () => m.admin_survey_reason_own_data(),
  FREE: () => m.admin_survey_reason_free(),
  LEARNING: () => m.admin_survey_reason_learning(),
  NO_ALTERNATIVE: () => m.admin_survey_reason_no_alternative(),
};

export const SURVEY_MEDIA_LABELS: Record<SurveyMedia, () => string> = {
  VIDEO: () => m.admin_survey_media_video(),
  GAMES: () => m.common_Games(),
  BOOKS: () => m.common_Books(),
  MUSIC: () => m.common_Music(),
};

export const SURVEY_PREVIOUS_TOOL_LABELS: Record<
  SurveyPreviousTool,
  () => string
> = {
  TRAKT: () => m.admin_survey_previous_trakt(),
  SIMKL: () => m.admin_survey_previous_simkl(),
  LETTERBOXD: () => m.admin_survey_previous_letterboxd(),
  TV_TIME: () => m.admin_survey_previous_tv_time(),
  GOODREADS: () => m.admin_survey_previous_goodreads(),
  STORYGRAPH: () => m.admin_survey_previous_storygraph(),
  BACKLOGGD: () => m.admin_survey_previous_backloggd(),
  SPREADSHEET: () => m.admin_survey_previous_spreadsheet(),
  NONE: () => m.admin_survey_previous_none(),
  OTHER: () => m.common_other(),
};

const ANSWER_LABELS: Record<
  "audience" | "hosting" | "source" | "reasons" | "media" | "previousTools",
  Record<string, (() => string) | undefined>
> = {
  audience: SURVEY_AUDIENCE_LABELS,
  hosting: SURVEY_HOSTING_LABELS,
  source: ACQUISITION_SOURCE_LABELS satisfies Record<
    AcquisitionSource,
    () => string
  >,
  reasons: SURVEY_REASON_LABELS,
  media: SURVEY_MEDIA_LABELS,
  previousTools: SURVEY_PREVIOUS_TOOL_LABELS,
};

/** An answer received by loomkeep.app, in words; the code itself if unknown. */
export function surveyAnswerLabel(
  question: keyof typeof ANSWER_LABELS,
  value: string,
): string {
  return ANSWER_LABELS[question][value]?.() ?? value;
}
