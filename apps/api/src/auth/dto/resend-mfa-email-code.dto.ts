import { IsString, MinLength } from "class-validator";

export class ResendMfaEmailCodeDto {
  @IsString()
  @MinLength(1)
  challengeId!: string;
}
