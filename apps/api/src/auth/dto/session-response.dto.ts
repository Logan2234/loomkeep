/** One active refresh-token session, i.e. one signed-in device. */
export class SessionResponseDto {
  id!: string;

  /**
   * Refresh-JWT id. Not a secret (a random UUID); retained for session audit
   * and server-side management, never read from a browser token.
   */
  jti!: string;

  /** True only for the session identified by the signed access cookie. */
  isCurrent!: boolean;

  /** Raw User-Agent captured at sign-in (device label); null if unknown. */
  userAgent!: string | null;

  /** ISO datetime the session started (survives token rotation). */
  createdAt!: string;

  /** ISO datetime of the last refresh — the session's last activity. */
  lastUsedAt!: string;
}
