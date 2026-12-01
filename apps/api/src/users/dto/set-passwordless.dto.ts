import { IsBoolean } from "class-validator";

export class SetPasswordlessDto {
  @IsBoolean()
  enabled!: boolean;
}
