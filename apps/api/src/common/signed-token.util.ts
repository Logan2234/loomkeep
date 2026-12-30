import { createHmac, timingSafeEqual } from "node:crypto";

/** What a token is for: one signed for a purpose is refused for any other. */
type TokenPurpose =
  "home-screen-widget" | "notification-action" | "podcast-cover";

// The access-token secret, but never its value: a key derived for one purpose
// only, so a token can't be mistaken for anything else the secret signs.
function signature(payload: string, purpose: TokenPurpose): Buffer {
  const secret = process.env.JWT_ACCESS_SECRET;
  if (!secret) throw new Error("JWT_ACCESS_SECRET is not set");
  const key = createHmac("sha256", secret).update(purpose).digest();
  return createHmac("sha256", key).update(payload).digest();
}

/**
 * Claims anyone can read but only this instance can write. Tokens already
 * handed out rely on this format.
 */
export function signToken(claims: object, purpose: TokenPurpose): string {
  const payload = Buffer.from(JSON.stringify(claims)).toString("base64url");
  return `${payload}.${signature(payload, purpose).toString("base64url")}`;
}

/** The token's claims, or null when it was tampered with. */
export function readToken<T>(token: string, purpose: TokenPurpose): T | null {
  const [payload, sig, extra] = token.split(".");
  if (!payload || !sig || extra !== undefined) return null;

  const expected = signature(payload, purpose);
  const provided = Buffer.from(sig, "base64url");

  if (
    provided.length !== expected.length ||
    !timingSafeEqual(provided, expected)
  ) {
    return null;
  }

  return JSON.parse(Buffer.from(payload, "base64url").toString()) as T;
}
