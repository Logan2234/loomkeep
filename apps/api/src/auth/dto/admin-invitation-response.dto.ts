import type { AdminInvitationStatus } from "@loomkeep/shared/contracts";
import { ApiProperty } from "@nestjs/swagger";

export class AdminInvitationRedeemerResponseDto {
  id!: string;
  username!: string;
  displayName!: string;
  avatarUrl!: string | null;
}

export class AdminInvitationResponseDto {
  id!: string;

  /** Only this address may redeem it; null for a link shared by hand. */
  email!: string | null;
  label!: string | null;
  maxUses!: number;
  useCount!: number;
  @ApiProperty({ enum: ["pending", "used", "expired", "revoked"] })
  status!: AdminInvitationStatus;

  expiresAt!: string;
  revokedAt!: string | null;

  /** Last time the link was mailed — null if it was only ever copied. */
  emailedAt!: string | null;
  createdAt!: string;

  /** Display name of whoever minted it — null once that account is deleted. */
  createdByName!: string | null;

  /** Accounts created through it, oldest first. */
  redeemedBy!: AdminInvitationRedeemerResponseDto[];
}
