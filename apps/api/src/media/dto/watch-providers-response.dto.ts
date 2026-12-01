import { WatchProviderResponseDto } from "./watch-provider-response.dto";

/** Where to watch, split by offer type, for one region. */
export class WatchProvidersResponseDto {
  /** ISO 3166-1 code of the country the offers are for ("FR"). */
  region!: string;

  /** Included in a subscription. */
  flatrate!: WatchProviderResponseDto[];

  /** Free, without ads. */
  free!: WatchProviderResponseDto[];

  /** Free, with ads. */
  ads!: WatchProviderResponseDto[];
  rent!: WatchProviderResponseDto[];
  buy!: WatchProviderResponseDto[];

  /** JustWatch deep link for the region, if any. */
  link!: string | null;
}
