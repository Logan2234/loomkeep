export class RemoveWebauthnCredentialResultDto {
  /** True when removing this credential left zero — `passwordlessEnabled` was force-disabled server-side. */
  passwordlessDisabled!: boolean;
}
