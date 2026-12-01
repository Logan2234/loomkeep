/** Outcome of the push send to one of the account's subscribed devices. */
export class AdminPushSendOutcomeResponseDto {
  userAgent!: string | null;
  ok!: boolean;

  /** Present when `ok` is false (rejected/expired subscription, send error…). */
  error?: string;
}

export class AdminPushSendResultResponseDto {
  /** How many devices the account had subscribed at send time. */
  subscriptionCount!: number;
  results!: AdminPushSendOutcomeResponseDto[];
}
