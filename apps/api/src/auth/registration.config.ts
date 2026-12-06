import type { ConfigService } from "@nestjs/config";
import { instanceSetting } from "../instance-settings/instance-settings.store";
import type { PrismaService } from "../prisma/prisma.service";

/**
 * Whether open sign-up is allowed on this instance: Admin � Settings, unless
 * the `REGISTRATION_ENABLED` env var pins it (see InstanceSettingsService).
 * Off on a new instance; an invitation lets a sign-up through either way.
 */
export function isRegistrationEnabled(config: ConfigService): boolean {
  return instanceSetting(config, "registrationEnabled");
}

/**
 * Whether a sign-up without an invitation goes through. A closed instance
 * still takes its first account: nobody could become its administrator
 * otherwise. With `ADMIN_EMAIL` set, that first account is the one with that
 * address, so a stranger finding a fresh instance first can't take it.
 */
export async function isRegistrationOpenFor(
  prisma: PrismaService,
  config: ConfigService,
  email?: string,
): Promise<boolean> {
  if (isRegistrationEnabled(config)) return true;

  const adminEmail = config.get<string>("ADMIN_EMAIL")?.trim().toLowerCase();

  if (email && adminEmail && email.trim().toLowerCase() !== adminEmail) {
    return false;
  }

  return (await prisma.user.findFirst({ select: { id: true } })) === null;
}
