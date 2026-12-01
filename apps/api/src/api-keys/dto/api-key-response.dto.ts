import type { ApiKeyScope } from "@loomkeep/shared/contracts";
import { API_KEY_SCOPES } from "@loomkeep/shared/contracts";
import { ApiProperty } from "@nestjs/swagger";

export class ApiKeyResponseDto {
  id!: string;
  name!: string;

  /** Last characters of the secret, to tell keys apart without revealing them. */
  suffix!: string;
  @ApiProperty({ enum: API_KEY_SCOPES, isArray: true })
  scopes!: ApiKeyScope[];

  /** ISO datetime; null for a key that never expires. */
  expiresAt!: string | null;
  lastUsedAt!: string | null;
  lastUsedIp!: string | null;
  createdAt!: string;
}
