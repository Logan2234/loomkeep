import { IsBoolean } from "class-validator";

export class SetEmailMfaDto {
  @IsBoolean()
  enabled!: boolean;
}
