import type { Prisma } from "@prisma/client";

/** The UserMfa columns that say which code factors an account has on. */
export const MFA_FACTORS_SELECT = {
  totpEnabled: true,
  emailEnabled: true,
} satisfies Prisma.UserMfaSelect;

export type MfaFactors = { totp: boolean; email: boolean };

/** An account without its UserMfa row has no code factor on. */
export function mfaFactorsOf(
  row: { totpEnabled: boolean; emailEnabled: boolean } | null | undefined,
): MfaFactors {
  return { totp: row?.totpEnabled ?? false, email: row?.emailEnabled ?? false };
}
