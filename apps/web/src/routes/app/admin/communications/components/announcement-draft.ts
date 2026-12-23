import type {
  AnnouncementDto,
  UpdateAnnouncementRequestDto,
} from "#lib/api/generated/contracts.js";
import type { NewsBanner } from "#lib/shell/news-banner.js";
import { Locale } from "@loomkeep/shared/catalog";
import { isSafeAnnouncementHref } from "@loomkeep/shared/rules";

/**
 * The announcement form's state. Dates are what a `datetime-local` input
 * reads and writes: the device's own time, without a zone.
 */
export interface AnnouncementDraft {
  template: AnnouncementDto["template"];
  severity: AnnouncementDto["severity"];
  placement: AnnouncementDto["placement"];
  dismissible: boolean;
  startsAt: string;
  endsAt: string;
  maintenanceStart: string;
  maintenanceEnd: string;
  texts: Record<string, string>;
  href: string;
}

export const emptyDraft = (): AnnouncementDraft => ({
  template: "maintenance_scheduled",
  severity: "warning",
  placement: "all",
  dismissible: true,
  startsAt: "",
  endsAt: "",
  maintenanceStart: "",
  maintenanceEnd: "",
  texts: Object.fromEntries(Locale.map((locale) => [locale, ""])),
  href: "",
});

const pad = (value: number) => String(value).padStart(2, "0");

function toLocalInput(iso: string | null): string {
  if (!iso) return "";
  const date = new Date(iso);
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function toIso(local: string): string | null {
  return local ? new Date(local).toISOString() : null;
}

export function draftFrom(announcement: AnnouncementDto): AnnouncementDraft {
  return {
    ...emptyDraft(),
    template: announcement.template,
    severity: announcement.severity,
    placement: announcement.placement,
    dismissible: announcement.dismissible,
    startsAt: toLocalInput(announcement.startsAt),
    endsAt: toLocalInput(announcement.endsAt),
    maintenanceStart: toLocalInput(announcement.maintenanceStart),
    maintenanceEnd: toLocalInput(announcement.maintenanceEnd),
    texts: { ...emptyDraft().texts, ...announcement.texts },
    href: announcement.href ?? "",
  };
}

export function draftToRequest(
  draft: AnnouncementDraft,
): UpdateAnnouncementRequestDto {
  return {
    template: draft.template,
    severity: draft.severity,
    placement: draft.placement,
    dismissible: draft.dismissible,
    startsAt: toIso(draft.startsAt),
    endsAt: toIso(draft.endsAt),
    maintenanceStart: toIso(draft.maintenanceStart),
    maintenanceEnd: toIso(draft.maintenanceEnd),
    texts: draft.texts,
    href: draft.href.trim() || null,
  };
}

/** What the API would refuse, caught before the admin presses Publish. */
export function isDraftPublishable(draft: AnnouncementDraft): boolean {
  const { startsAt, endsAt, maintenanceStart, maintenanceEnd, href } = draft;

  if (startsAt && endsAt && new Date(endsAt) <= new Date(startsAt)) {
    return false;
  }

  if (href.trim() && !isSafeAnnouncementHref(href.trim())) return false;

  switch (draft.template) {
    case "maintenance_scheduled":
      return (
        !!maintenanceStart &&
        !!maintenanceEnd &&
        new Date(maintenanceEnd) > new Date(maintenanceStart)
      );
    case "custom":
      return Object.values(draft.texts).some((text) => text.trim());
    case "degraded_service":
    case "work_in_progress":
      return true;
  }
}

/** The strip as visitors would see this draft. */
export function previewOf(draft: AnnouncementDraft): NewsBanner {
  const { template, severity, dismissible, texts } = draft;
  const request = draftToRequest(draft);

  return {
    template,
    severity,
    dismissible,
    maintenanceStart: request.maintenanceStart,
    maintenanceEnd: request.maintenanceEnd,
    texts,
    href: request.href,
  };
}
