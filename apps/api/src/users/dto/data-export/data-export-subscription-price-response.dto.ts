import type { DataExportSubscriptionPrice } from "../../../account/data-export.types";

export class DataExportSubscriptionPriceResponseDto implements DataExportSubscriptionPrice {
  /**
   * TMDB watch provider id of the streaming service.
   * @example 8
   */
  providerId!: number;

  /**
   * The monthly price in the currency's minor unit (cents).
   * @example 1349
   */
  amountMinor!: number;

  /**
   * ISO 4217 currency code.
   * @example "EUR"
   */
  currency!: string;

  /**
   * When it last changed.
   * @example "2026-12-07T19:00:00.000Z"
   */
  updatedAt!: string;
}
