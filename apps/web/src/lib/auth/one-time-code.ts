import { RECOVERY_CODE_LENGTH } from "@loomkeep/shared/contracts";

const RECOVERY_HALF = RECOVERY_CODE_LENGTH / 2;

/**
 * Formats a recovery code field as it's typed into: upper case, and the dash
 * of XXXXX-XXXXX added by the field itself. Erasing that dash also takes the
 * character before it, otherwise the next keystroke would put it straight
 * back.
 */
export function formatRecoveryCode(next: string, previous: string): string {
  let chars = next
    .replace(/[^0-9a-z]/gi, "")
    .toUpperCase()
    .slice(0, RECOVERY_CODE_LENGTH);

  if (next.length < previous.length && chars === previous.replace(/-/g, "")) {
    chars = chars.slice(0, -1);
  }

  return chars.length < RECOVERY_HALF
    ? chars
    : `${chars.slice(0, RECOVERY_HALF)}-${chars.slice(RECOVERY_HALF)}`;
}
