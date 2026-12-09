import type { GameSearchViaDto } from "#lib/api/generated/contracts.js";
import { m } from "#lib/paraglide/messages.js";
import type { GameVersionKind } from "@loomkeep/shared/contracts";

const VERSION_KIND_LABEL: Record<GameVersionKind, () => string> = {
  ORIGINAL: () => m.game_version_kind_original(),
  REMAKE: () => m.game_version_kind_remake(),
  REMASTER: () => m.game_version_kind_remaster(),
  EXPANDED: () => m.game_version_kind_expanded(),
  STANDALONE_EXPANSION: () => m.game_version_kind_standalone(),
  FORK: () => m.game_version_kind_fork(),
};

export const versionKindLabel = (kind: GameVersionKind): string =>
  VERSION_KIND_LABEL[kind]();

/** Why a search shows this game: "Contains Phantom Liberty"… */
export function searchViaLabel({ kind, title }: GameSearchViaDto): string {
  switch (kind) {
    case "ADDON":
      return m.game_search_via_addon({ title });
    case "EDITION":
      return m.game_search_via_edition({ title });
    case "PORT":
      return m.game_search_via_port({ title });
    case "COMPILATION":
      return m.game_search_via_compilation({ title });
  }
}
