export const FeatureFlag = {
  PREMIUM_FEATURES: "premium-features",
  /**
   * The redesigned interface, for the accounts whose email the flag's
   * constraint lists. Read it through `GET /feature-flags/mine`, never with
   * the web's `liveFlags`: that client doesn't know the account.
   */
  UI_V2: "ui-v2",
} as const;
