import type { WebauthnRegistrationVerifyRequestDto } from "@loomkeep/shared/contracts";
import { ApiProperty } from "@nestjs/swagger";
import type { RegistrationResponseJSON } from "@simplewebauthn/server";
import { IsObject, IsString, MinLength } from "class-validator";

// `response` is the raw JSON produced by @simplewebauthn/browser's
// startRegistration() — validated cryptographically by
// @simplewebauthn/server's verifyRegistrationResponse().
export class WebauthnRegistrationVerifyDto implements WebauthnRegistrationVerifyRequestDto {
  @IsString()
  @MinLength(1)
  webauthnChallengeId!: string;

  // An open JSON object: Swagger would otherwise describe it as an empty one.
  @ApiProperty({ type: "object", additionalProperties: true })
  @IsObject()
  response!: RegistrationResponseJSON;

  @IsString()
  @MinLength(1)
  name!: string;
}
