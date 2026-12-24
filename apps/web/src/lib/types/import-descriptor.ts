import { type FeatureBadgeKey } from "#lib/shell/feature-badges.js";
import type { Domain } from "@loomkeep/shared/enums";

type ImportSourceBase = {
  domain: Domain;
  label: string;
  description: string;
};

export type AvailableImportSourceDescriptor = ImportSourceBase & {
  comingSoon?: false;
  href: string;
  input: {
    type: "csv" | "xml" | "zip" | "steamId" | "username" | "oauth";
    accept?: string;
    placeholder?: string;
    textEncoding?: string;
    /**
     * Several files in one run (IMDb's or TMDB's ratings, watchlist…), sent as
     * a JSON array of `{ name, text }` — the name tells them apart.
     */
    multiple?: boolean;
    /**
     * A username source whose API reaches only part of the history: its
     * export ZIP can be sent instead, under this label.
     */
    orZip?: { label: string };
  };
  noun: {
    one: string;
    many: string;
  };
  /** Never offers to replace the library with the export. */
  addsOnly?: boolean;
  /** The review's button, when it isn't "Import". */
  commitLabel?: string;
  /** A line under a finished import. */
  doneNote?: string;
  newBadgeKey?: FeatureBadgeKey;
  /** The docs page walking through this source's import. */
  guide?: string;
};

export type ImportSourceDescriptor =
  | AvailableImportSourceDescriptor
  | (ImportSourceBase & { comingSoon: true; newBadgeKey?: FeatureBadgeKey });
