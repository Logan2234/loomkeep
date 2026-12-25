import type { PublicConfigDto } from "#lib/api/generated/contracts.js";
import { Domain } from "@loomkeep/shared/enums";

/**
 * Global runtime config (Svelte 5 runes), loaded once at startup from
 * `GET /api/config` (see initConfig in api/config.ts). Drives which optional
 * surfaces the app renders. Defaults to social OFF, gamification OFF,
 * registration OFF so nothing optional shows until the
 * deployment confirms its actual config — adminMfaEnforced defaults to true
 * instead, the safe direction for a security gate (fail closed, not open,
 * if the config fetch fails). `domains` defaults to every domain: hiding them
 * all on a failed fetch would empty the app, and the API enforces the gate.
 * `implements` keeps it in step with the API's contract: a field added to
 * `GET /api/config` has to land here too.
 */
class AppConfig implements PublicConfigDto {
  premiumFeaturesEnabled = $state(false);
  socialEnabled = $state(false);
  chatEnabled = $state(false);
  gamificationEnabled = $state(false);
  contactFormEnabled = $state(false);
  registrationEnabled = $state(false);
  publicApiEnabled = $state(false);
  askAcquisitionSource = $state(false);
  domains = $state<Domain[]>(Object.values(Domain));
  adminMfaEnforced = $state(true);
  version = $state("");
  gitSha = $state("");
  supportEmail = $state("");
  // True until the API says otherwise: without e-mail, admins get extra
  // powers over a password, so the unknown case shows the ordinary button.
  mailConfigured = $state(true);
  termsUrl = $state("");
  privacyUrl = $state("");
  instanceName = $state("");
  welcomeMessage = $state("");
  redirectVisitorsEnabled = $state(false);
}

export const appConfig = new AppConfig();
