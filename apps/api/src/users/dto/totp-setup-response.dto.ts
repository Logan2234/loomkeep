export class TotpSetupResponseDto {
  otpauthUri!: string;

  /** Shown as a "can't scan? enter manually" fallback. */
  secret!: string;
}
