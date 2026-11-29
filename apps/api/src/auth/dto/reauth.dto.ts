import {
  REAUTH_METHODS,
  type ReauthMethod,
  type ReauthRequestDto,
} from "@loomkeep/shared/contracts";
import { ApiProperty } from "@nestjs/swagger";
import type { AuthenticationResponseJSON } from "@simplewebauthn/server";
import { IsIn, IsObject, IsOptional, IsString } from "class-validator";

export class ReauthDto implements ReauthRequestDto {
  @IsIn(REAUTH_METHODS)
  method!: ReauthMethod;

  @IsOptional()
  @IsString()
  password?: string;

  @IsOptional()
  @IsString()
  code?: string;

  @IsOptional()
  @IsString()
  webauthnChallengeId?: string;

  // An open JSON object: Swagger would otherwise describe it as an empty one.
  @ApiProperty({ type: "object", additionalProperties: true })
  @IsOptional()
  @IsObject()
  response?: AuthenticationResponseJSON;
}
