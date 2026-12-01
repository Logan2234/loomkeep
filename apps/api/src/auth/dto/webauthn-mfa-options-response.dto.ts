import type { PublicKeyCredentialRequestOptionsJSON } from "@simplewebauthn/server";

export class WebauthnMfaOptionsResultDto {
  webauthnChallengeId!: string;
  options!: PublicKeyCredentialRequestOptionsJSON;
}
