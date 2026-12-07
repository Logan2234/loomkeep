import { SubscriptionPriceResponseDto } from "./subscription-price.dto";

/** One of the user's streaming services, measured against their pile. */
export class SubscribedServiceResponseDto {
  /**
   * TMDB watch provider id.
   * @example 8
   */
  providerId!: number;

  /**
   * Titles of the pile this service includes in the user's country.
   * @example 14
   */
  pileTitles!: number;

  /**
   * Minutes left to watch on those titles.
   * @example 3660
   */
  pileMinutes!: number;

  /**
   * Minutes watched over the last 30 days, among the titles this service
   * includes today.
   * @example 1320
   */
  minutesLast30Days!: number;

  /**
   * The last viewing of a title this service includes today; null if none.
   * @example "2026-12-03T21:14:00.000Z"
   */
  lastWatchedAt!: string | null;

  /** What the user pays for it each month, if they said. */
  price!: SubscriptionPriceResponseDto | null;
}

/** A service the user doesn't have that includes several titles of their pile. */
export class OtherServiceResponseDto {
  /**
   * TMDB watch provider id.
   * @example 119
   */
  providerId!: number;

  /**
   * Titles of the pile it includes in the user's country.
   * @example 6
   */
  pileTitles!: number;
}

export class SubscriptionsBilanResponseDto {
  /**
   * The country whose offers were counted, ISO 3166-1 alpha-2.
   * @example "FR"
   */
  region!: string;

  /** The user's services, most pile titles first. */
  services!: SubscribedServiceResponseDto[];

  /** Services the user doesn't have, most pile titles first. */
  others!: OtherServiceResponseDto[];

  /**
   * Pile titles whose offers haven't been read yet: they count nowhere
   * until their next refresh.
   * @example 2
   */
  pendingTitles!: number;
}
