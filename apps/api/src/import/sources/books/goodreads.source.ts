import { Injectable } from "@nestjs/common";
import { BookItemService } from "../../../books/book-item.service";
import { PrismaService } from "../../../prisma/prisma.service";
import { AgeGateService } from "../../../users/age-gate.service";
import { ImportReviewWriter } from "../../import-review.writer";
import { BookCsvSource } from "./book-csv.source";
import { parseGoodreadsCsv, type ParsedGoodreadsRow } from "./goodreads.parser";

/**
 * Goodreads CSV import. Only the CSV parsing is source-specific; the
 * resolve/plan/commit mechanics live in {@link BookCsvSource}.
 */
@Injectable()
export class GoodreadsImportSource extends BookCsvSource<ParsedGoodreadsRow> {
  readonly id = "goodreads";

  constructor(
    prisma: PrismaService,
    bookItemService: BookItemService,
    ageGate: AgeGateService,
    reviewWriter: ImportReviewWriter,
  ) {
    super(prisma, bookItemService, ageGate, reviewWriter);
  }

  protected parseCsv(csv: string): ParsedGoodreadsRow[] {
    return parseGoodreadsCsv(csv);
  }
}
