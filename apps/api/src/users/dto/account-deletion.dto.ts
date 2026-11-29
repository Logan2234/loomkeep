import { AccountDeletionReason } from "@loomkeep/shared/enums";
import { ApiPropertyOptional } from "@nestjs/swagger";
import { IsIn, IsOptional, IsString } from "class-validator";

export class ScheduleAccountDeletionDto {
  /** Optional, recorded anonymously once the account is gone. */
  @ApiPropertyOptional({ enum: Object.values(AccountDeletionReason) })
  @IsOptional()
  @IsIn(Object.values(AccountDeletionReason))
  reason?: AccountDeletionReason;
}

/** The token from the link in the "deletion scheduled" email. */
export class CancelAccountDeletionDto {
  @IsString()
  token!: string;
}
