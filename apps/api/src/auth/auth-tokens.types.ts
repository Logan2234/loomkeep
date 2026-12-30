/** A fresh access/refresh token pair, set as cookies by `auth-cookies.ts`. */
export interface AuthTokens {
  accessToken: string;
  refreshToken: string;
}

/** What a refresh hands out: no refresh token when the browser's stands. */
export type RefreshedTokens = Pick<AuthTokens, "accessToken"> &
  Partial<AuthTokens>;
