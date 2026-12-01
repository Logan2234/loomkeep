import { Transform } from "class-transformer";
import { IsEmail } from "class-validator";
import { normalizeEmail } from "../../common/email.util";

export class ChangeEmailDto {
  @Transform(({ value }) => normalizeEmail(value))
  @IsEmail()
  newEmail!: string;
}
