import type { ReauthMethod } from "@loomkeep/shared/contracts";

/** `GET /auth/reauth`. */
export class ReauthStatusResponseDto {
  /** The methods the account has, strongest first; `password` is always there. */
  methods!: ReauthMethod[];

  /** When this session's confirmation runs out; null when there's none. */
  confirmedUntil!: string | null;
}

export class ReauthResultResponseDto {
  confirmedUntil!: string;
}
