import { WebauthnCredentialResponseDto } from "./webauthn-credential-response.dto";

export class MfaStatusResponseDto {
  totpEnabled!: boolean;
  emailEnabled!: boolean;
  recoveryCodesRemaining!: number;
  webauthnCredentials!: WebauthnCredentialResponseDto[];

  /** Only ever true while `webauthnCredentials` is non-empty. */
  passwordlessEnabled!: boolean;
}
