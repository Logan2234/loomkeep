import { PUSH_LIMITS } from "@loomkeep/shared/contracts";
import { IsOptional, IsString, MaxLength } from "class-validator";

/** A push sent to every subscribed device on the instance, not just one account. */
export class SendAdminBroadcastPushDto {
  /** Defaults to a canned admin-broadcast message when omitted. */
  @IsOptional()
  @IsString()
  @MaxLength(PUSH_LIMITS.title)
  title?: string;

  @IsOptional()
  @IsString()
  @MaxLength(PUSH_LIMITS.body)
  body?: string;
}
