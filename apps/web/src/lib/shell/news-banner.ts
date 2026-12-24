/**
 * The site-wide announcement strip. An admin writes it in Admin ›
 * Communications and every page reads it from `GET /api/announcement`; the
 * operator guide is at
 * https://docs.loomkeep.app/self-hosting/instance-settings/#the-announcement-strip.
 *
 * `template` picks one of the translated messages, so the strip stays in the
 * reader's language. The one exception is `custom`: there `texts` holds the
 * text itself, one entry per language — see `customText`.
 */
import type { AnnouncementDto } from "#lib/api/generated/contracts.js";

/** What the strip needs, so the admin form can preview a draft with it. */
export type NewsBanner = Pick<
  AnnouncementDto,
  | "template"
  | "severity"
  | "dismissible"
  | "maintenanceStart"
  | "maintenanceEnd"
  | "texts"
  | "href"
>;

/**
 * A `custom` banner's text for `locale`: that language if it's there, else
 * English, else whichever language comes first.
 */
export function customText(
  texts: Record<string, string>,
  locale: string,
): string {
  return texts[locale] ?? texts.en ?? Object.values(texts)[0] ?? "";
}

/** Whether `now` falls inside the announcement's optional display window. */
export function isNewsBannerLive(
  { startsAt, endsAt }: Pick<AnnouncementDto, "startsAt" | "endsAt">,
  now: Date,
): boolean {
  if (startsAt && now < new Date(startsAt)) return false;
  if (endsAt && now >= new Date(endsAt)) return false;
  return true;
}

/** Whether `pathname` is a signed-in page, which has the app's navigation. */
export const isAppPath = (pathname: string): boolean =>
  pathname === "/app" || pathname.startsWith("/app/");

/** Whether the announcement is meant for the page at `pathname`. */
export function newsBannerFitsPage(
  { placement }: Pick<AnnouncementDto, "placement">,
  pathname: string,
): boolean {
  if (placement === "all") return true;
  return (placement === "app") === isAppPath(pathname);
}
