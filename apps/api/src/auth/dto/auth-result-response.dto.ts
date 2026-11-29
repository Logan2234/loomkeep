import { UserResponseDto } from "../../users/dto/user-response.dto";

/** Successful registration and completed MFA-login response. */
export class AuthResultResponseDto {
  user!: UserResponseDto;
}
