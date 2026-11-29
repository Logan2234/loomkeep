import { Injectable } from "@nestjs/common";
import { AnilistProvider } from "../../../media/providers/anilist.provider";
import type { ImportMatchResponseDto } from "../../dto/import-match-response.dto";
import type { ImportMovie, ImportShow } from "../../media-import-model";
import {
  type MediaImportMatchResolver,
  toMatch,
} from "../media/media-match-resolver";

/** Resolves MAL's anime ids exclusively through AniList's `idMal` field. */
@Injectable()
export class AnilistMatchResolver implements MediaImportMatchResolver {
  constructor(private readonly anilist: AnilistProvider) {}

  async resolveShow(show: ImportShow): Promise<ImportMatchResponseDto | null> {
    const malId = show.externalIds.anilist;
    if (!malId) return null;

    try {
      const summary = await this.anilist.getSummaryByMalId(malId);
      return summary ? toMatch(summary) : null;
    } catch {
      return null;
    }
  }

  async resolveMovie(
    _movie: ImportMovie,
  ): Promise<ImportMatchResponseDto | null> {
    return null;
  }
}
