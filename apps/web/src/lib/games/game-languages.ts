import type { GameLanguageDto } from "#lib/api/generated/contracts.js";

export type GameLanguageLevel = "full" | "text" | "none";

/**
 * How far a game goes in the viewer's language: voiced, text only (interface
 * or subtitles), or not at all. Every regional variant counts ("fr-CA" for a
 * French viewer). Null when IGDB lists no language at all: nothing to say.
 */
export function gameLanguageLevel(
  languages: GameLanguageDto[],
  locale: string,
): GameLanguageLevel | null {
  if (languages.length === 0) return null;

  const base = locale.split("-")[0].toLowerCase();
  const mine = languages.filter(
    (l) => l.locale.split("-")[0].toLowerCase() === base,
  );
  if (mine.some((l) => l.audio)) return "full";
  if (mine.some((l) => l.interface || l.subtitles)) return "text";
  return "none";
}

/** The viewer's language first, then the rest in IGDB's order. */
export function viewerLanguageFirst(
  languages: GameLanguageDto[],
  locale: string,
): GameLanguageDto[] {
  const base = locale.split("-")[0].toLowerCase();
  const isMine = (l: GameLanguageDto) =>
    l.locale.split("-")[0].toLowerCase() === base;
  return [...languages.filter(isMine), ...languages.filter((l) => !isMine(l))];
}

export interface LanguageGroups {
  /** The viewer's own, one row for all its regional variants. */
  mine: Omit<GameLanguageDto, "locale"> | null;
  /** Voiced and written. */
  full: GameLanguageDto[];
  /** The others: what they lack is said beside each. */
  partial: GameLanguageDto[];
}

/** The languages by what they give: the viewer's own apart, then the rest. */
export function groupLanguages(
  languages: GameLanguageDto[],
  locale: string,
): LanguageGroups {
  const base = locale.split("-")[0].toLowerCase();
  const isMine = (l: GameLanguageDto) =>
    l.locale.split("-")[0].toLowerCase() === base;
  const isFull = (l: GameLanguageDto) => l.audio && l.subtitles && l.interface;

  const mine = languages.filter(isMine);
  const others = languages.filter((l) => !isMine(l));
  return {
    mine:
      mine.length > 0
        ? {
            audio: mine.some((l) => l.audio),
            subtitles: mine.some((l) => l.subtitles),
            interface: mine.some((l) => l.interface),
          }
        : null,
    full: others.filter(isFull),
    partial: others.filter((l) => !isFull(l)),
  };
}
