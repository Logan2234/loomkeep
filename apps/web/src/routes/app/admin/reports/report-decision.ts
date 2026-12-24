import {
  deleteAdminUser,
  recordAdminListEdit,
  removeAdminReportedList,
  resolveAdminReport,
  takeAdminProfileMeasures,
  takeDownAdminReport,
} from "#lib/api/client.js";
import type { ReportDto } from "#lib/api/generated/contracts.js";
import {
  defaultModerationBasis,
  REPORT_CATEGORY_LABELS,
  REPORT_MOTIF_LABELS,
} from "#lib/constants/report-labels.js";
import { DAY_MS } from "#lib/ui/date.js";
import type { ModerationLegalBasis } from "@loomkeep/shared/enums";

/** What the decision modal applies: it is one form for every measure. */
export type DecisionMode =
  "take-down" | "list-remove" | "list-edit" | "profile";

type SuspendFor = "7" | "30" | "90" | "custom";

/** The modal's form. Profile measures combine; deleting excludes them all. */
export interface DecisionDraft {
  reasonText: string;
  legalBasis: ModerationLegalBasis;
  tosClause: string;
  removeAvatar: boolean;
  clearBio: boolean;
  changeName: boolean;
  newDisplayName: string;
  suspend: boolean;
  suspendFor: SuspendFor;
  /** `YYYY-MM-DD`, for a custom end. */
  suspendDate: string;
  deleteAccount: boolean;
}

/** The form as it opens: prefilled from the report, all of it editable. */
export function draftFor(report: ReportDto): DecisionDraft {
  return {
    reasonText:
      report.reason ??
      (report.motif
        ? REPORT_MOTIF_LABELS[report.motif]
        : report.category
          ? REPORT_CATEGORY_LABELS[report.category]
          : ""),
    ...defaultModerationBasis(report.category),
    removeAvatar: report.profilePart === "PHOTO",
    clearBio: report.profilePart === "BIO",
    changeName: report.profilePart === "NAME",
    newDisplayName: report.target?.label ?? "",
    suspend: false,
    suspendFor: "7",
    suspendDate: "",
    deleteAccount: false,
  };
}

/** When the suspension chosen ends; null without one, or with no valid end. */
export function suspensionEnd(
  draft: DecisionDraft,
  now = Date.now(),
): Date | null {
  if (!draft.suspend) return null;
  if (draft.suspendFor !== "custom")
    return new Date(now + Number(draft.suspendFor) * DAY_MS);
  const end = draft.suspendDate ? new Date(`${draft.suspendDate}T00:00`) : null;
  return end && end.getTime() > now ? end : null;
}

export const choosesProfileMeasure = (
  draft: DecisionDraft,
  suspendUntil: Date | null,
): boolean =>
  draft.deleteAccount ||
  draft.removeAvatar ||
  draft.clearBio ||
  (draft.changeName && draft.newDisplayName.trim().length > 0) ||
  suspendUntil !== null;

/** The decision as the form holds it now: it runs after the undo delay. */
export function decisionFor(
  report: ReportDto,
  mode: DecisionMode,
  draft: DecisionDraft,
  suspendUntil: Date | null,
): () => Promise<void> {
  const reason = {
    reasonText: draft.reasonText,
    legalBasis: draft.legalBasis,
    // Only a terms breach names a clause; illegality stands on its own.
    tosClause: draft.legalBasis === "TOS_BREACH" ? draft.tosClause : undefined,
  };

  switch (mode) {
    case "list-remove":
      return () => removeAdminReportedList(report.id, reason);
    case "list-edit":
      return () => recordAdminListEdit(report.id, reason);

    case "profile": {
      if (draft.deleteAccount) {
        return () =>
          deleteAdminUser(report.targetId, reason).then(() =>
            resolveAdminReport(report.id, "RESOLVED"),
          );
      }

      const measures = {
        ...reason,
        removeAvatar: draft.removeAvatar,
        clearBio: draft.clearBio,
        displayName: draft.changeName ? draft.newDisplayName.trim() : undefined,
        suspendUntil: suspendUntil?.toISOString(),
      };
      return () => takeAdminProfileMeasures(report.id, measures);
    }

    default:
      return () => takeDownAdminReport(report.id, reason);
  }
}
