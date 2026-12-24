import type { Component } from "svelte";
import type { Period } from "./calendar";
import { christmas } from "./christmas";

/**
 * The places a season may decorate, each drawn over a positioned host:
 * - `splash`: behind the loading screen;
 * - `logo`: a square around the logo;
 * - `header`: in the flow, under the home's title;
 * - `poster`: over a large poster of the home;
 * - `avatar`: a square around the picture, which may be overflowed;
 * - `wall`: over the public pages' poster wall, `--beam-x` and `--beam-y`
 *   telling where the projector points.
 */
export type SeasonSlot =
  "splash" | "logo" | "header" | "poster" | "avatar" | "wall";

export interface Season {
  /** Also the home's `data-season`, for the season's stylesheet. */
  id: string;
  period: Period;
  decor: Partial<
    Record<
      SeasonSlot,
      {
        component: Component;
        /** A shorter period than the season's own. */
        period?: Period;
      }
    >
  >;
}

/** The first one on wins: list a short season before a long one it falls in. */
const SEASONS: Season[] = [christmas];

export function seasonOn(date: Date): Season | null {
  return SEASONS.find((season) => season.period(date)) ?? null;
}

export function decorOn(slot: SeasonSlot, date: Date): Component | null {
  const decor = seasonOn(date)?.decor[slot];
  if (!decor || (decor.period && !decor.period(date))) return null;
  return decor.component;
}
