import type { PublicKeyCredentialCreationOptionsJSON } from "@simplewebauthn/server";

/** Step 1 of adding a passkey from settings: server-generated attestation challenge. */
export class WebauthnRegistrationOptionsResponseDto {
  webauthnChallengeId!: string;
  options!: PublicKeyCredentialCreationOptionsJSON;
}
