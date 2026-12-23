import type { GameSource } from "@loomkeep/shared/enums";
import type { GameExternalId, GameItem } from "@prisma/client";
import { yearOf } from "../common/date.util";
import { canonicalExternalId } from "../common/external-id.util";
import { isItemUpcoming } from "../work/release-date.util";
import type { GameItemResponseDto } from "./dto/game-item-response.dto";

export function toGameItemDto(
  game: GameItem & { externalIds: GameExternalId[] },
): GameItemResponseDto {
  return {
    id: game.id,
    title: game.title,
    coverUrl: game.coverUrl,
    canonicalSource: game.canonicalSource as GameSource,
    sourceId: canonicalExternalId(game, game.externalIds),
    releaseYear: yearOf(game.releaseDate),
    ...(isItemUpcoming(game) ? { upcoming: true } : {}),
  };
}
