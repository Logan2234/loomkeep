/** An album's Wikipedia introduction, to show with its credit. */
export class WikipediaSummaryResponseDto {
  /** Plain text, CC BY-SA: shown with a link to the article. */
  text!: string;

  /** The article it comes from. */
  url!: string;

  /** The article's language: the reader's, or English as a fallback. */
  lang!: string;
}

export class MusicWikipediaResponseDto {
  /** Null when the album has no Wikipedia article, or Wikipedia failed. */
  summary!: WikipediaSummaryResponseDto | null;
}
