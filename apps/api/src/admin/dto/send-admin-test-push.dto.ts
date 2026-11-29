import { type AlertKey, PUSH_SAMPLE_KEYS } from "@loomkeep/shared/catalog";
import { PUSH_LIMITS } from "@loomkeep/shared/contracts";
import {
  IsBoolean,
  IsEmail,
  IsIn,
  IsOptional,
  IsString,
  MaxLength,
} from "class-validator";

/** Which registered account to target when sending an admin test push. */
export class SendAdminTestPushDto {
  @IsEmail()
  email!: string;

  /**
   * A sample of this alert's push, as the account would get it, buttons
   * included; `title` and `body` are then ignored. Omitted: a custom push.
   */
  @IsOptional()
  @IsIn(PUSH_SAMPLE_KEYS)
  type?: AlertKey;

  /** The sample's buttons are refused by the server, to see a failed action. */
  @IsOptional()
  @IsBoolean()
  failingActions?: boolean;

  /** Defaults to a canned admin-test message when omitted. */
  @IsOptional()
  @IsString()
  @MaxLength(PUSH_LIMITS.title)
  title?: string;

  @IsOptional()
  @IsString()
  @MaxLength(PUSH_LIMITS.body)
  body?: string;
}
