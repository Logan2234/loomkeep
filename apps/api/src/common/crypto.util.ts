import { OTP_CODE_LENGTH } from "@loomkeep/shared/contracts";
import { createHash, randomBytes, randomInt } from "node:crypto";

export function sha256Hex(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}

export function randomToken(
  bytes: number,
  encoding: "hex" | "base64url",
): string {
  return randomBytes(bytes).toString(encoding);
}

export function randomOtpCode(): string {
  return randomInt(0, 10 ** OTP_CODE_LENGTH)
    .toString()
    .padStart(OTP_CODE_LENGTH, "0");
}
