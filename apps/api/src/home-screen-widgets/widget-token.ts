import { readToken, signToken } from "../common/signed-token.util";

export interface WidgetClaims {
  userId: string;
  /** The app's session (`RefreshToken.id`): the token dies with it. */
  sessionId: string;
}

/**
 * What the Android app's widgets (MOB-20) send instead of a session. It has
 * no expiry of its own: the session it names expires, rotates or is signed
 * out, and the token with it.
 */
export function signWidgetToken({ userId, sessionId }: WidgetClaims): string {
  return signToken({ userId, sessionId }, "home-screen-widget");
}

/** The token's claims, or null when it was tampered with. */
export function verifyWidgetToken(token: string): WidgetClaims | null {
  return readToken<WidgetClaims>(token, "home-screen-widget");
}
