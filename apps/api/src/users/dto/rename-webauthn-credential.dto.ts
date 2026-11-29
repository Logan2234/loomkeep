import { WEBAUTHN_NAME_MAX_LENGTH } from "@loomkeep/shared/contracts";
import { IsString, MaxLength, MinLength } from "class-validator";

export class RenameWebauthnCredentialDto {
  /** The new user-chosen label — no identity confirmation, this isn't a security-changing action. */
  @IsString()
  @MinLength(1)
  @MaxLength(WEBAUTHN_NAME_MAX_LENGTH)
  name!: string;
}
