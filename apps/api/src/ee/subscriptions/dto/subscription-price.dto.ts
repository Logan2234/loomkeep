import { Type } from "class-transformer";
import { IsInt, Matches, Max, Min } from "class-validator";

// A million units: room for a plan priced in rupiah or pesos (an Indonesian
// Netflix plan is 18 600 000 minor units), still far from Int's limit.
const MAX_AMOUNT_MINOR = 100_000_000;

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
