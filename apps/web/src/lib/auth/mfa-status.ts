import type { MfaStatusDto } from "#lib/api/generated/contracts.js";

/**
 * At this many unused recovery codes or fewer, running out stops being a
 * detail of the 2FA screen and becomes an account-level warning: the settings
 * layout shows a banner on every section.
 */
const RECOVERY_CODES_LOW_THRESHOLD = 2;

type SecondFactors = Pick<
  MfaStatusDto,
  "totpEnabled" | "emailEnabled" | "webauthnCredentials"
>;

/** Whether the account has a second factor, whichever it is. */
export const hasMfa = (status: SecondFactors | null | undefined): boolean =>
  !!status &&
  (status.totpEnabled ||
    status.emailEnabled ||
    status.webauthnCredentials.length > 0);

export const recoveryCodesLow = (
  status:
    | (SecondFactors & Pick<MfaStatusDto, "recoveryCodesRemaining">)
    | null
    | undefined,
): boolean =>
  !!status &&
  hasMfa(status) &&
  status.recoveryCodesRemaining <= RECOVERY_CODES_LOW_THRESHOLD;
