import { appConfig } from "../shell/config.svelte";
import { typedRequest } from "./generated/typed-request";

const getPublicConfig = () => typedRequest("/config", { withAuth: false });

/** The site-wide announcement strip; public, so no sign-in needed. */
export const getAnnouncement = () =>
  typedRequest("/announcement", { withAuth: false });

/** A self-host's contact address, for signed-in members only. */
export async function loadInstanceContact(): Promise<void> {
  try {
    const { email } = await typedRequest("/instance-contact");
    appConfig.supportEmail = email;
  } catch {
    // The contact link is simply not offered.
  }
}

/**
 * Loads the deployment's public config into the global store at startup.
 * Best-effort: on failure everything optional stays off (the safe default).
 */
export async function initConfig(): Promise<void> {
  try {
    const config = await getPublicConfig();
    appConfig.premiumFeaturesEnabled = config.premiumFeaturesEnabled;
    appConfig.socialEnabled = config.socialEnabled;
    appConfig.chatEnabled = config.chatEnabled;
    appConfig.gamificationEnabled = config.gamificationEnabled;
    appConfig.contactFormEnabled = config.contactFormEnabled;
    appConfig.registrationEnabled = config.registrationEnabled;
    appConfig.publicApiEnabled = config.publicApiEnabled;
    appConfig.askAcquisitionSource = config.askAcquisitionSource;
    appConfig.domains = config.domains;
    appConfig.adminMfaEnforced = config.adminMfaEnforced;
    appConfig.version = config.version;
    appConfig.gitSha = config.gitSha;
    // A self-host's contact comes from /instance-contact, behind sign-in.
    if (config.supportEmail) appConfig.supportEmail = config.supportEmail;
    appConfig.mailConfigured = config.mailConfigured;
    appConfig.termsUrl = config.termsUrl;
    appConfig.privacyUrl = config.privacyUrl;
    appConfig.instanceName = config.instanceName;
    appConfig.welcomeMessage = config.welcomeMessage;
    appConfig.redirectVisitorsEnabled = config.redirectVisitorsEnabled;
  } catch {
    appConfig.premiumFeaturesEnabled = false;
    appConfig.socialEnabled = false;
    appConfig.chatEnabled = false;
    appConfig.gamificationEnabled = false;
    appConfig.contactFormEnabled = false;
    appConfig.registrationEnabled = false;
    appConfig.publicApiEnabled = false;
    appConfig.askAcquisitionSource = false;
    appConfig.adminMfaEnforced = true;
    appConfig.version = "";
    appConfig.gitSha = "";
  }
}
