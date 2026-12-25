import { IsString, MaxLength } from "class-validator";

export class FeatureFlagsDto {
  /**
   * Emails of the accounts that have the V2 interface, comma-separated.
   * @example "alice@example.com, bob@example.com"
   */
  @IsString()
  @MaxLength(5000)
  uiV2Emails!: string;
}
