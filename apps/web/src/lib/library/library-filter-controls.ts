import { ALBUM_TYPE_OPTIONS } from "#lib/constants/album-types.js";
import { MEDIA_TYPE_OPTIONS } from "#lib/constants/media-types.js";
import { m } from "#lib/paraglide/messages.js";
import type { IconName } from "#lib/types/icon-name.js";
import { type SelectOption } from "#lib/types/select-option.js";
import type {
  MusicAlbumType,
  SavedViewDomain,
} from "@loomkeep/shared/contracts";
import type { MediaType } from "@loomkeep/shared/enums";
import type { LibraryFilters } from "./library-filters.svelte";

/** A filter in use, kept in sight on the toolbar and removable from there. */
export interface FilterToken {
  key: string;
  label: string;
  remove: () => void;
}

const labelOf = (options: SelectOption[], value: string) =>
  options.find((option) => option.value === value)?.label ?? value;

/** What the filters panel filters on, one token per filter. */
export function filterTokens(
  filters: LibraryFilters,
  platformOptions: SelectOption[],
  ownershipOptions: SelectOption[] = [],
): FilterToken[] {
  const tokens: FilterToken[] = [
    ...filters.types.map((type) => ({
      key: `type-${type}`,
      label: labelOf(MEDIA_TYPE_OPTIONS, type),
      remove: () => (filters.types = filters.types.filter((t) => t !== type)),
    })),
    ...filters.platforms.map((platform) => ({
      key: `platform-${platform}`,
      label: labelOf(platformOptions, platform),
      remove: () =>
        (filters.platforms = filters.platforms.filter((p) => p !== platform)),
    })),
    ...filters.albumTypes.map((albumType) => ({
      key: `release-${albumType}`,
      label: labelOf(ALBUM_TYPE_OPTIONS, albumType),
      remove: () =>
        (filters.albumTypes = filters.albumTypes.filter(
          (t) => t !== albumType,
        )),
    })),
  ];

  if (filters.favoritesOnly) {
    tokens.push({
      key: "favorites",
      label: m.common_favorites(),
      remove: () => (filters.favoritesOnly = false),
    });
  }

  if (filters.loan !== null) {
    tokens.push({
      key: "loan",
      label:
        filters.loan === "LENT"
          ? m.library_loan_lent()
          : m.library_loan_borrowed(),
      remove: () => (filters.loan = null),
    });
  }

  tokens.push(
    ...filters.ownership.map((status) => ({
      key: `ownership-${status}`,
      label:
        status === "NONE"
          ? m.library_ownership_unset_token()
          : labelOf(ownershipOptions, status),
      remove: () =>
        (filters.ownership = filters.ownership.filter((s) => s !== status)),
    })),
  );

  if (filters.freeToRead) {
    tokens.push({
      key: "free-to-read",
      label: m.library_free_to_read_chip(),
      remove: () => (filters.freeToRead = false),
    });
  }

  if (filters.backlog) {
    tokens.push({
      key: "backlog",
      label:
        filters.backlog === "LATE"
          ? m.library_backlog_late()
          : m.podcast_episodes_caught_up(),
      remove: () => (filters.backlog = null),
    });
  }

  if (filters.onMyServices) {
    tokens.push({
      key: "my-services",
      label: m.library_my_services_chip(),
      remove: () => (filters.onMyServices = false),
    });
  }

  return tokens;
}

/** The panel's list of values proper to the domain, where it has one. */
export function extraFilter(
  filters: LibraryFilters,
  domain: SavedViewDomain,
  platformOptions: SelectOption[],
): {
  extraLabel: string;
  extraOptions: SelectOption[];
  extra: string[];
  onExtra: (values: string[]) => void;
} | null {
  switch (domain) {
    case "MEDIA":
      return {
        extraLabel: m.common_type(),
        extraOptions: MEDIA_TYPE_OPTIONS,
        extra: filters.types,
        onExtra: (values) => (filters.types = values as MediaType[]),
      };
    case "GAMES":
      return {
        extraLabel: m.game_platform_filter(),
        extraOptions: platformOptions,
        extra: filters.platforms,
        onExtra: (values) => (filters.platforms = values),
      };
    case "MUSIC":
      return {
        extraLabel: m.music_release_type(),
        extraOptions: ALBUM_TYPE_OPTIONS,
        extra: filters.albumTypes,
        onExtra: (values) => (filters.albumTypes = values as MusicAlbumType[]),
      };
    default:
      return null;
  }
}

/** The panel's on/off filters, under "favorites only". */
export function filterSwitches(
  filters: LibraryFilters,
  domain: SavedViewDomain,
  hasServices: boolean,
) {
  const switches: {
    key: string;
    label: string;
    short?: string;
    icon: IconName;
    hint: string;
    checked: boolean;
    onChange: (next: boolean) => void;
  }[] = [];

  // Nobody lends a podcast.
  if (domain !== "PODCASTS") {
    switches.push(
      {
        key: "loan-lent",
        label: m.library_loan_lent(),
        icon: "share",
        hint: m.library_loan_lent_hint(),
        checked: filters.loan === "LENT",
        onChange: (next) => (filters.loan = next ? "LENT" : null),
      },
      {
        key: "loan-borrowed",
        label: m.library_loan_borrowed(),
        icon: "reply",
        hint: m.library_loan_borrowed_hint(),
        checked: filters.loan === "BORROWED",
        onChange: (next) => (filters.loan = next ? "BORROWED" : null),
      },
    );
  }

  if (domain === "BOOKS") {
    switches.push({
      key: "free-to-read",
      label: m.library_free_to_read(),
      short: m.library_free_to_read_chip(),
      icon: "book-open",
      hint: m.library_free_to_read_hint(),
      checked: filters.freeToRead,
      onChange: (next) => (filters.freeToRead = next),
    });
  }

  if (domain === "PODCASTS") {
    switches.push(
      {
        key: "backlog-late",
        label: m.library_backlog_late(),
        icon: "headphones",
        hint: m.library_backlog_late_hint(),
        checked: filters.backlog === "LATE",
        onChange: (next) => (filters.backlog = next ? "LATE" : null),
      },
      {
        key: "backlog-up-to-date",
        label: m.podcast_episodes_caught_up(),
        icon: "check",
        hint: m.library_backlog_up_to_date_hint(),
        checked: filters.backlog === "UP_TO_DATE",
        onChange: (next) => (filters.backlog = next ? "UP_TO_DATE" : null),
      },
    );
  }

  if (domain === "MEDIA") {
    switches.push({
      key: "my-services",
      label: m.library_my_services(),
      short: m.library_my_services_chip(),
      icon: "tv",
      hint: hasServices
        ? m.library_my_services_hint()
        : m.library_my_services_none_hint(),
      checked: filters.onMyServices,
      onChange: (next) => (filters.onMyServices = next),
    });
  }

  return switches;
}
