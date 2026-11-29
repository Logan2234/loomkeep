/** `recoveryCodes` is only present when this call generated the account's first-ever batch. */
export class ConfirmTotpResultDto {
  recoveryCodes?: string[];
}
