import { IsString, MaxLength } from "class-validator";

export class PreviewInvitationDto {
  @IsString()
  @MaxLength(128)
  token!: string;
}
