import { BookSummaryResponseDto } from "./book-summary-response.dto";

export class BookSearchResponseDto {
  results!: BookSummaryResponseDto[];
}
