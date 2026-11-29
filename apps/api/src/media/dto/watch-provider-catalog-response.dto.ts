import { WatchProviderResponseDto } from "./watch-provider-response.dto";

/** Every watch provider of a region, to pick one's own services from. */
export class WatchProviderCatalogResponseDto {
  /** The region the list is for: the one asked for, else the automatic one. */
  region!: string;

  /** Every region JustWatch covers, as ISO 3166-1 codes. */
  regions!: string[];

  /** Most used in the region first. */
  providers!: WatchProviderResponseDto[];
}
