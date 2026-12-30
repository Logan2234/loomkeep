import { primaryWebOrigin } from "./web-origin.util";

/** The API's address as a browser or a mail client reaches it, no trailing slash. */
export function publicApiUrl(): string {
  return (
    process.env.PUBLIC_API_URL ||
    `${primaryWebOrigin(process.env.WEB_ORIGIN)}/api`
  ).replace(/\/$/, "");
}
