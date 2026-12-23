import type { GameSource } from "@loomkeep/shared/enums";
import type { GameExternalId, GameItem } from "@prisma/client";
import { yearOf } from "../common/date.util";
import { canonicalExternalId } from "../common/external-id.util";
import type { GameItemResponseDto } from "./dto/game-item-response.dto";
import { isGameItemUpcoming } from "./game-release.util";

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
    ...(isGameItemUpcoming(game) ? { upcoming: true } : {}),
  };
}
