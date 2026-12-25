import { m } from "#lib/paraglide/messages.js";
import { deviceLabel } from "@loomkeep/shared/rules";

/** "Chrome on Windows", from a user agent. */
export function deviceName(userAgent: string | null): string {
  const label = deviceLabel(userAgent);
  if (!label) return m.settings_sessions_unknown_device();

  const [browser, system] = label.split(" · ");
  return system ? m.admin_user_device({ browser, system }) : label;
}
