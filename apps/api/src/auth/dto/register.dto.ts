import { Locale, type Locale as LocaleCode } from "@loomkeep/shared/catalog";
import { USER_LIMITS } from "@loomkeep/shared/contracts";
import {
  PASSWORD_DIGIT_RE,
  PASSWORD_MAX_LENGTH,
  PASSWORD_MIN_LENGTH,
  PASSWORD_SPECIAL_RE,
  PASSWORD_UPPERCASE_RE,
} from "@loomkeep/shared/rules";
import { Transform } from "class-transformer";
import {
  Equals,
  IsBoolean,
  IsEmail,
  IsIn,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  MinLength,
} from "class-validator";
import { normalizeEmail } from "../../common/email.util";

export class RegisterDto {
  @Transform(({ value }) => normalizeEmail(value))
  @IsEmail()
  email!: string;

  @IsString()
  @MinLength(PASSWORD_MIN_LENGTH)
  @MaxLength(PASSWORD_MAX_LENGTH)
  @Matches(PASSWORD_UPPERCASE_RE, {
    message: "password must contain at least one uppercase letter",
  })
  @Matches(PASSWORD_DIGIT_RE, {
    message: "password must contain at least one digit",
  })
  @Matches(PASSWORD_SPECIAL_RE, {
    message: "password must contain at least one special character",
  })
  password!: string;

  @IsString()
  @MinLength(1)
  @MaxLength(USER_LIMITS.displayName)
  displayName!: string;

  /** Locale selected on the signup page. Older clients may omit it. */
  @IsOptional()
  @IsIn(Locale)
  locale?: LocaleCode;

  /**
   * `true` once the person accepted the instance's terms or privacy policy.
   * Required on loomkeep.app and on a self-host that set either.
   */
  @IsOptional()
  @IsBoolean()
  acceptedTerms?: boolean;

  /** Must be `true` — self-certification of the 15+ minimum age, the account isn't created otherwise. */
  @Equals(true, { message: "age certification is required" })
  certifiedAge!: boolean;

  // Required only when TURNSTILE_SECRET_KEY is set — TurnstileService.verify
  // treats a missing token as a failed check in that case.
  @IsOptional()
  @IsString()
  turnstileToken?: string;

  /** Raw token from an invitation link — lets the sign-up through even while registration is closed. */
  @IsOptional()
  @IsString()
  @MaxLength(128)
  inviteToken?: string;
}
