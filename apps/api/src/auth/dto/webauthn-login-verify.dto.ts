import type { WebauthnLoginVerifyRequestDto } from "@loomkeep/shared/contracts";
import { ApiProperty } from "@nestjs/swagger";
import type { AuthenticationResponseJSON } from "@simplewebauthn/server";
import { IsObject, IsString, MinLength } from "class-validator";

export class WebauthnLoginVerifyDto implements WebauthnLoginVerifyRequestDto {
  @IsString()
  @MinLength(1)
  webauthnChallengeId!: string;

  // An open JSON object: Swagger would otherwise describe it as an empty one.
  @ApiProperty({ type: "object", additionalProperties: true })
  @IsObject()
  response!: AuthenticationResponseJSON;
}
