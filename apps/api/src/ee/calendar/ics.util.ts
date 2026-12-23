import { episodeCode } from "@loomkeep/shared/contracts";
import { workPath } from "@loomkeep/shared/rules";
import { utcDateKey } from "../../common/date.util";
import type { CalendarEntryResponseDto } from "../../library/dto/calendar-entry-response.dto";
import type { PremiereResponseDto } from "../../media/dto/premiere-response.dto";

const CRLF = "\r\n";
// RFC 5545 §3.1: content lines must be folded at 75 octets, continuation
// lines start with a single space.
const FOLD_WIDTH = 75;

function foldLine(line: string): string {
  if (line.length <= FOLD_WIDTH) return line;
  const parts: string[] = [];
  let rest = line;

  while (rest.length > FOLD_WIDTH) {
    parts.push(rest.slice(0, FOLD_WIDTH));
    rest = rest.slice(FOLD_WIDTH);
  }

  parts.push(rest);
  return parts.join(CRLF + " ");
}

function escapeText(value: string): string {
  return value
    .replace(/\\/g, "\\\\")
    .replace(/;/g, "\\;")
    .replace(/,/g, "\\,")
    .replace(/\n/g, "\\n");
}

// Episode air dates carry no reliable time-of-day (TMDB gives a date),
// so events are rendered as all-day (VALUE=DATE) rather than timed — a timed
// UTC midnight would shift to the wrong calendar day in western timezones.
function formatDateOnly(date: Date): string {
  return utcDateKey(date).replace(/-/g, "");
}

function formatTimestampUtc(date: Date): string {
  return date
    .toISOString()
    .replace(/[-:]/g, "")
    .replace(/\.\d{3}Z$/, "Z");
}

function eventSummary(entry: CalendarEntryResponseDto): string {
  if (entry.game) return entry.game.title;
  if (entry.album)
    return `${entry.album.artists.join(", ")} – ${entry.album.title}`;
  const title = entry.mediaItem?.title ?? "";
  if (entry.mediaItem?.type === "MOVIE") return title;
  return `${title} ${episodeCode(entry.seasonNumber, entry.episodeNumber)}`;
}

function eventUid(entry: CalendarEntryResponseDto): string {
  if (entry.game) return `${entry.game.id}-game@loomkeep.app`;
  if (entry.album) return `${entry.album.id}-album@loomkeep.app`;
  const id = entry.mediaItem?.id ?? "";
  return entry.mediaItem?.type === "MOVIE"
    ? `${id}-movie-${entry.releaseRegion}@loomkeep.app`
    : `${id}-${entry.seasonNumber}-${entry.episodeNumber}@loomkeep.app`;
}

function calendarHeader(name: string): string[] {
  return [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Loomkeep//Calendrier de sorties//FR",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    `X-WR-CALNAME:${escapeText(name)}`,
    "REFRESH-INTERVAL;VALUE=DURATION:PT12H",
  ];
}

function closeCalendar(lines: string[]): string {
  lines.push("END:VCALENDAR");
  return lines.map(foldLine).join(CRLF) + CRLF;
}

/**
 * The series premiering soon as an RFC 5545 .ics feed: one all-day event per
 * first episode, linking to the series page.
 */
export function buildPremieresIcs(
  premieres: PremiereResponseDto[],
  options: { name: string; webOrigin: string },
): string {
  const now = formatTimestampUtc(new Date());
  const lines = calendarHeader(options.name);

  for (const premiere of premieres) {
    const url = `${options.webOrigin}${workPath({ domain: "MEDIA", type: "SERIES", sourceId: premiere.sourceId })}`;
    lines.push(
      "BEGIN:VEVENT",
      `UID:${premiere.sourceId}-premiere@loomkeep.app`,
      `DTSTAMP:${now}`,
      `DTSTART;VALUE=DATE:${premiere.firstAirDate.replace(/-/g, "")}`,
      `SUMMARY:${escapeText(`${premiere.title} (${premiere.networkName})`)}`,
      `URL:${url}`,
    );

    if (premiere.overview) {
      lines.push(`DESCRIPTION:${escapeText(premiere.overview)}`);
    }

    lines.push("END:VEVENT");
  }

  return closeCalendar(lines);
}

/** Renders a user's upcoming-release calendar as an RFC 5545 .ics feed. */
export function buildCalendarIcs(entries: CalendarEntryResponseDto[]): string {
  const now = formatTimestampUtc(new Date());
  const lines = calendarHeader("Loomkeep");

  for (const entry of entries) {
    const start = new Date(entry.airDate);
    lines.push(
      "BEGIN:VEVENT",
      `UID:${eventUid(entry)}`,
      `DTSTAMP:${now}`,
      `DTSTART;VALUE=DATE:${formatDateOnly(start)}`,
    );

    // A game or an album dated to a month spans it, rather than claiming its 1st.
    if (entry.releasePrecision === "MONTH") {
      const end = new Date(start);
      end.setUTCMonth(end.getUTCMonth() + 1);
      lines.push(`DTEND;VALUE=DATE:${formatDateOnly(end)}`);
    }

    lines.push(`SUMMARY:${escapeText(eventSummary(entry))}`);

    if (entry.episodeTitle) {
      lines.push(`DESCRIPTION:${escapeText(entry.episodeTitle)}`);
    }

    lines.push("END:VEVENT");
  }

  return closeCalendar(lines);
}
