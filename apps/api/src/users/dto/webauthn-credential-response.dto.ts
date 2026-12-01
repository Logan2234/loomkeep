export class WebauthnCredentialResponseDto {
  id!: string;
  name!: string;
  deviceType!: "singleDevice" | "multiDevice";
  createdAt!: string;
  lastUsedAt!: string | null;
}
