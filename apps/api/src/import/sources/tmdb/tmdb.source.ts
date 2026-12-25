import { Injectable } from "@nestjs/common";
import { MediaItemService } from "../../../media/media-item.service";
import { PrismaService } from "../../../prisma/prisma.service";
import { readImportFiles } from "../../import-files.util";
import { ImportReviewWriter } from "../../import-review.writer";
import type { ParsedImport } from "../../media-import-model";
import { MediaImportSource } from "../media/media-import.source";
import { MediaMatchResolver } from "../media/media-match-resolver";
import { parseTmdbExport } from "./tmdb.parser";

/** TMDB's CSV exports (ratings, watchlist, favorites), matched by TMDB id. */
@Injectable()
export class TmdbImportSource extends MediaImportSource<ParsedImport> {
  readonly id = "tmdb";

  constructor(
    prisma: PrismaService,
    mediaItemService: MediaItemService,
    matchResolver: MediaMatchResolver,
    reviewWriter: ImportReviewWriter,
  ) {
    super(prisma, mediaItemService, matchResolver, reviewWriter);
  }

  parseInput(input: string): ParsedImport {
    return { source: this.id, ...parseTmdbExport(readImportFiles(input)) };
  }
}
