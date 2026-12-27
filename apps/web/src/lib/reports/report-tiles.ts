import {
  REPORT_CATEGORY_HINTS,
  REPORT_CATEGORY_LABELS,
} from "#lib/constants/report-labels.js";
import { m } from "#lib/paraglide/messages.js";
import type { IconName } from "#lib/types/icon-name.js";
import type { ReportCategory } from "@loomkeep/shared/enums";

export interface ReportTile {
  icon: IconName;
  categories: ReportCategory[];
  label: string;
  hint: string;
}

// What people report most comes first. Categories that read alike share a
// tile, and the motif picked next tells them apart.
const TILES: {
  icon: IconName;
  categories: ReportCategory[];
  label?: () => string;
  hint?: () => string;
}[] = [
  { icon: "eye-off", categories: ["SPOILER"] },
  { icon: "warning", categories: ["HARASSMENT"] },
  { icon: "flag", categories: ["HATE_SPEECH"] },
  { icon: "mail", categories: ["SPAM"] },
  { icon: "mask", categories: ["IMPERSONATION"] },
  {
    icon: "shield",
    categories: ["ILLEGAL_CONTENT", "MINOR_ENDANGERMENT"],
    label: m.report_tile_illegal,
    hint: m.report_tile_illegal_hint,
  },
  {
    icon: "flame",
    categories: ["SEXUAL_CONTENT", "VIOLENCE"],
    label: m.report_tile_shocking,
    hint: m.report_tile_shocking_hint,
  },
  {
    icon: "info",
    categories: ["MISINFORMATION", "MISLEADING_REVIEW"],
    label: m.report_tile_misleading,
    hint: m.report_tile_misleading_hint,
  },
  { icon: "copy", categories: ["STOLEN_CONTENT"] },
  { icon: "user-minus", categories: ["NONCOMPLIANT_ACCOUNT"] },
  { icon: "question", categories: ["OTHER"] },
];

/** The tiles for what may be reported here, each down to those categories. */
export function reportTiles(allowed: ReportCategory[]): ReportTile[] {
  return TILES.flatMap(({ icon, categories, label, hint }) => {
    const kept = categories.filter((category) => allowed.includes(category));
    if (kept.length === 0) return [];
    const shared = kept.length > 1;
    return [
      {
        icon,
        categories: kept,
        label: (shared && label?.()) || REPORT_CATEGORY_LABELS[kept[0]],
        hint: (shared && hint?.()) || REPORT_CATEGORY_HINTS[kept[0]],
      },
    ];
  });
}
