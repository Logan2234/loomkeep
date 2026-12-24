import type { ApiKeyScope } from "@loomkeep/shared/contracts";
import { API_KEY_NAME_MAX_LENGTH } from "@loomkeep/shared/contracts";
import { ApiProperty } from "@nestjs/swagger";
import {
  ArrayNotEmpty,
  ArrayUnique,
  IsArray,
  IsDateString,
  IsIn,
  IsNotEmpty,
  IsString,
  MaxLength,
  ValidateIf,
} from "class-validator";
import { API_KEY_SCOPES } from "../api-key.constants";

export class CreateApiKeyRequestDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(API_KEY_NAME_MAX_LENGTH)
  name!: string;

  @ApiProperty({ enum: API_KEY_SCOPES, isArray: true })
  @IsArray()
  @ArrayNotEmpty()
  @ArrayUnique()
  @IsIn(API_KEY_SCOPES, { each: true })
  scopes!: ApiKeyScope[];

  /** ISO datetime in the future, or null for a key that never expires. */
  @ValidateIf((_, value) => value !== null)
  @IsDateString()
  expiresAt!: string | null;
}
