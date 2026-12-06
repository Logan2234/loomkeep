import { utcDateKey } from "../common/date.util";
import type {
  AdminSelfHostSurveyResponseDto,
  AdminSurveyCountResponseDto,
} from "./dto/admin-self-host-survey-response.dto";

const MISSING_SHOWN = 30;
const CONTACTS_SHOWN = 50;

interface AnswerRow {
  day: Date;
  audience: string | null;
  hosting: string | null;
  source: string | null;
  reasons: string[];
  media: string[];
  previousTools: string[];
  missing: string | null;
  version: string;
  locale: string | null;
}

function tally(values: (string | null)[]): AdminSurveyCountResponseDto[] {
  const counts = new Map<string, number>();

  for (const value of values) {
    if (value) counts.set(value, (counts.get(value) ?? 0) + 1);
  }

  return [...counts]
    .map(([value, count]) => ({ value, count }))
    .sort((a, b) => b.count - a.count || a.value.localeCompare(b.value));
}

export function summarizeSurvey(
  rows: AnswerRow[],
  contacts: { day: Date; email: string }[],
): AdminSelfHostSurveyResponseDto {
  const newestFirst = [...rows].sort(
    (a, b) => b.day.getTime() - a.day.getTime(),
  );

  return {
    total: rows.length,
    audience: tally(rows.map((r) => r.audience)),
    hosting: tally(rows.map((r) => r.hosting)),
    source: tally(rows.map((r) => r.source)),
    reasons: tally(rows.flatMap((r) => r.reasons)),
    media: tally(rows.flatMap((r) => r.media)),
    previousTools: tally(rows.flatMap((r) => r.previousTools)),
    locales: tally(rows.map((r) => r.locale)),
    missing: newestFirst
      .filter((r) => r.missing)
      .slice(0, MISSING_SHOWN)
      .map((r) => ({
        day: utcDateKey(r.day),
        text: r.missing as string,
        version: r.version,
      })),
    contacts: [...contacts]
      .sort((a, b) => b.day.getTime() - a.day.getTime())
      .slice(0, CONTACTS_SHOWN)
      .map((c) => ({ day: utcDateKey(c.day), email: c.email })),
  };
}
