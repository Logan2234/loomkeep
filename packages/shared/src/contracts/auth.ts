export const OTP_CODE_LENGTH = 6;
export const RECOVERY_CODE_LENGTH = 10;

/** Which MFA method(s) a login challenge accepts, given what the account has enabled. */
export type MfaMethod = "totp" | "email" | "webauthn" | "recovery";

/**
 * How the signed-in user can prove it's them again before a sensitive action,
 * strongest first. Recovery and e-mail codes don't count: the first are kept
 * for a lost factor, the second land in a mailbox a session thief may hold.
 */
export const REAUTH_METHODS = ["webauthn", "totp", "password"] as const;
export type ReauthMethod = (typeof REAUTH_METHODS)[number];

/** How long a confirmation lets sensitive actions through on its session. */
export const REAUTH_WINDOW_MS = 10 * 60 * 1000;
