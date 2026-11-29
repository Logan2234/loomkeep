import { ApiKeyResponseDto } from "./api-key-response.dto";

/** The only response that ever carries the secret. */
export class CreatedApiKeyResponseDto {
  apiKey!: ApiKeyResponseDto;
  secret!: string;
}
