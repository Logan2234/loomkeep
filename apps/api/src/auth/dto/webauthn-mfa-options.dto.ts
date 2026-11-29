import { IsString, MinLength } from "class-validator";

/** Step 1 of the WebAuthn 2nd factor at login: given a pending `MfaLoginChallenge`, the assertion challenge. */
export class WebauthnMfaOptionsDto {
  @IsString()
  @MinLength(1)
  challengeId!: string;
}
