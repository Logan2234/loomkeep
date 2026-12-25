import { Injectable } from "@nestjs/common";
import { BookItemService } from "../../../books/book-item.service";
import { PrismaService } from "../../../prisma/prisma.service";
import { AgeGateService } from "../../../users/age-gate.service";
import { ImportReviewWriter } from "../../import-review.writer";
import { parseBabelioCsv, type ParsedBabelioRow } from "./babelio.parser";
import { BookCsvSource } from "./book-csv.source";

@Injectable()
export class BabelioImportSource extends BookCsvSource<ParsedBabelioRow> {
  readonly id = "babelio";

  constructor(
    prisma: PrismaService,
    bookItemService: BookItemService,
    ageGate: AgeGateService,
    reviewWriter: ImportReviewWriter,
  ) {
    super(prisma, bookItemService, ageGate, reviewWriter);
  }

  protected parseCsv(csv: string): ParsedBabelioRow[] {
    return parseBabelioCsv(csv);
  }
}
