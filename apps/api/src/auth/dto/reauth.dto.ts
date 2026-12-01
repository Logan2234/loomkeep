import { REAUTH_METHODS, type ReauthMethod } from "@loomkeep/shared/contracts";
import { ApiProperty } from "@nestjs/swagger";
import type { AuthenticationResponseJSON } from "@simplewebauthn/server";
import { IsIn, IsObject, IsOptional, IsString } from "class-validator";

/** `POST /auth/reauth`: the proof for one method. */
export class ReauthDto {
  @IsIn(REAUTH_METHODS)
  method!: ReauthMethod;

  /** With `password`. */
  @IsOptional()
  @IsString()
  password?: string;

  /** With `totp`: the authenticator app's current code. */
  @IsOptional()
  @IsString()
  code?: string;

  /** With `webauthn`: from `POST /auth/reauth/webauthn-options`. */
  @IsOptional()
  @IsString()
  webauthnChallengeId?: string;

  // An open JSON object: Swagger would otherwise describe it as an empty one.
  @ApiProperty({ type: "object", additionalProperties: true })
  @IsOptional()
  @IsObject()
  response?: AuthenticationResponseJSON;
}
