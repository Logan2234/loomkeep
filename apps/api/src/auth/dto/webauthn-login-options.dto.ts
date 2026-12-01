import { Transform } from "class-transformer";
import { IsString, MinLength } from "class-validator";
import { normalizeEmail } from "../../common/email.util";

/** Step 1 of a passwordless login: no password involved, so the account is looked up by identifier alone. */
export class WebauthnLoginOptionsDto {
  // Email or username, lowercased like LoginDto's: both are stored lowercase.
  @Transform(({ value }) => normalizeEmail(value))
  @IsString()
  @MinLength(1)
  identifier!: string;
}
