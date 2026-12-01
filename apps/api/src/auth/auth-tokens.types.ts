/** A fresh access/refresh token pair, set as cookies by `auth-cookies.ts`. */
export interface AuthTokens {
  accessToken: string;
  refreshToken: string;
}
