import { MediaSummaryResponseDto } from "./media-summary-response.dto";
import { WatchProviderResponseDto } from "./watch-provider-response.dto";

/** A title of a discovery shelf. */
export class DiscoverItemResponseDto extends MediaSummaryResponseDto {
  /**
   * The user's service that includes it in its subscription. Null on the
   * cinema and trending shelves.
   */
  provider!: WatchProviderResponseDto | null;
}
