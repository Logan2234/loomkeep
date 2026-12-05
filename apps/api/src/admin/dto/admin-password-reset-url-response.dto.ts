export class AdminPasswordResetUrlResponseDto {
  /** The reset page, with its single-use token. Valid one hour. */
  url!: string;
}
