import { OTP_CODE_LENGTH } from "@loomkeep/shared/contracts";
import { IsString, Length } from "class-validator";

export class ConfirmEmailChangeDto {
  @IsString()
  @Length(OTP_CODE_LENGTH, OTP_CODE_LENGTH)
  code!: string;
}
