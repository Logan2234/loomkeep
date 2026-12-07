import { Type } from "class-transformer";
import { IsInt, Matches, Max, Min } from "class-validator";

/** Far above any streaming plan, low enough to catch a typo in cents. */
const MAX_AMOUNT_MINOR = 100_000;

export class SetSubscriptionPriceBody {
  /**
   * The monthly price in the currency's minor unit (cents).
   * @example 1349
   */
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(MAX_AMOUNT_MINOR)
  amountMinor!: number;

  /**
   * ISO 4217 currency code.
   * @example "EUR"
   */
  @Matches(/^[A-Z]{3}$/)
  currency!: string;
}

export class SubscriptionPriceResponseDto {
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
}
