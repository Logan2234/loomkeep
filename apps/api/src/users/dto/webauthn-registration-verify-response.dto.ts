import { WebauthnCredentialResponseDto } from "./webauthn-credential-response.dto";

export class WebauthnRegistrationVerifyResultDto {
  credential!: WebauthnCredentialResponseDto;

  /** Only present when this is the account's first-ever MFA method — same convention as ConfirmTotpResponseDto. */
  recoveryCodes?: string[];
}
