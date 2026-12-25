import type { ConfigService } from "@nestjs/config";
import { vi } from "vitest";
import type { MailService } from "../mail/mail.service";
import type { PrismaService } from "../prisma/prisma.service";
import { PublicConfigController } from "./public-config.controller";

vi.mock("node:fs/promises", () => ({
  readFile: vi.fn().mockResolvedValue(JSON.stringify({ version: "9.9.9" })),
}));

function makeController(
  env: Record<string, string | undefined>,
  { contact = false, accounts = 0 } = {},
) {
  const config = {
    get: vi.fn((key: string) => env[key]),
  } as unknown as ConfigService;
  const mail = {
    canReceiveContact: () => contact,
    isConfigured: () => false,
  } as unknown as MailService;

  const prisma = {
    user: {
      findFirst: vi.fn(() =>
        Promise.resolve(accounts ? { id: "user-1" } : null),
      ),
    },
  } as unknown as PrismaService;

  return {
    controller: new PublicConfigController(config, mail, prisma),
    config,
  };
}

describe("PublicConfigController", () => {
  const ORIGINAL_GIT_SHA = process.env.GIT_SHA;

  afterEach(() => {
    process.env.GIT_SHA = ORIGINAL_GIT_SHA;
  });

  it("enforces plans only when the development variable says so", async () => {
    await expect(makeController({}).controller.get()).resolves.toMatchObject({
      premiumFeaturesEnabled: false,
    });
    await expect(
      makeController({ PREMIUM_FEATURES_ENABLED: "true" }).controller.get(),
    ).resolves.toMatchObject({ premiumFeaturesEnabled: true });
  });

  it("shows a closed instance as open until its first account exists", async () => {
    const closed = { REGISTRATION_ENABLED: "false" };

    await expect(
      makeController(closed, { accounts: 0 }).controller.get(),
    ).resolves.toMatchObject({ registrationEnabled: true });
    await expect(
      makeController(closed, { accounts: 1 }).controller.get(),
    ).resolves.toMatchObject({ registrationEnabled: false });
  });

  it('reports publicApiEnabled=false only when PUBLIC_API_ENABLED is "false"', async () => {
    const off = makeController({ PUBLIC_API_ENABLED: "false" });
    await expect(off.controller.get()).resolves.toMatchObject({
      publicApiEnabled: false,
    });
    const unset = makeController({});
    await expect(unset.controller.get()).resolves.toMatchObject({
      publicApiEnabled: true,
      askAcquisitionSource: false,
    });
  });

  it("offers only the domains turned on and with their catalogue key", async () => {
    const { controller } = makeController({
      TMDB_API_TOKEN: "token",
      PODCASTINDEX_API_KEY: "key",
      PODCASTINDEX_API_SECRET: "secret",
      MUSIC_DOMAIN_ENABLED: "false",
    });
    await expect(controller.get()).resolves.toMatchObject({
      domains: ["MEDIA", "BOOKS", "PODCASTS", "BOARDGAMES"],
    });
  });

  it.each([
    ["loomkeep.app", { WEB_ORIGIN: "https://loomkeep.app" }, true],
    [
      "a development instance forced hosted",
      { PUBLIC_FORCE_HOSTED: "true" },
      true,
    ],
    ["a self-host", { WEB_ORIGIN: "https://media.example.org" }, false],
  ])(
    "asks the acquisition source on %s only when it should",
    async (_name, env, asked) => {
      await expect(makeController(env).controller.get()).resolves.toMatchObject(
        {
          askAcquisitionSource: asked,
        },
      );
    },
  );

  const OWN_SETTINGS = {
    TERMS_URL: "https://example.org/terms",
    PRIVACY_URL: "https://example.org/privacy",
    INSTANCE_NAME: "Chez nous",
    INSTANCE_WELCOME_MESSAGE: "Bienvenue",
    REDIRECT_VISITORS_ENABLED: "true",
    MAIL_SUPPORT_ADDRESS: "help@example.org",
  };

  // The contact is for members: it stays out of the anonymous answer.
  it("hands a self-host its own texts, never its contact", async () => {
    const { controller } = makeController(OWN_SETTINGS);

    await expect(controller.get()).resolves.toMatchObject({
      termsUrl: "https://example.org/terms",
      privacyUrl: "https://example.org/privacy",
      instanceName: "Chez nous",
      welcomeMessage: "Bienvenue",
      redirectVisitorsEnabled: true,
      supportEmail: "",
    });
  });

  it("ignores those settings on loomkeep.app", async () => {
    const { controller } = makeController({
      ...OWN_SETTINGS,
      WEB_ORIGIN: "https://loomkeep.app",
    });

    await expect(controller.get()).resolves.toMatchObject({
      termsUrl: "",
      privacyUrl: "",
      instanceName: "",
      welcomeMessage: "",
      redirectVisitorsEnabled: false,
      supportEmail: "help@example.org",
    });
  });

  it('reports socialEnabled=true only when SOCIAL_ENABLED is exactly "true"', async () => {
    delete process.env.GIT_SHA;
    const { controller } = makeController({ SOCIAL_ENABLED: "true" });
    await expect(controller.get()).resolves.toEqual({
      premiumFeaturesEnabled: false,
      socialEnabled: true,
      chatEnabled: false,
      gamificationEnabled: false,
      contactFormEnabled: false,
      registrationEnabled: true,
      publicApiEnabled: true,
      askAcquisitionSource: false,
      domains: ["BOOKS", "MUSIC", "BOARDGAMES"],
      adminMfaEnforced: false,
      version: "9.9.9",
      gitSha: "unknown",
      supportEmail: "",
      mailConfigured: false,
      termsUrl: "",
      privacyUrl: "",
      instanceName: "",
      welcomeMessage: "",
      redirectVisitorsEnabled: false,
    });
  });

  it('reports gamificationEnabled=true only when GAMIFICATION_ENABLED is exactly "true"', async () => {
    delete process.env.GIT_SHA;
    const { controller } = makeController({ GAMIFICATION_ENABLED: "true" });
    await expect(controller.get()).resolves.toEqual({
      premiumFeaturesEnabled: false,
      socialEnabled: false,
      chatEnabled: false,
      gamificationEnabled: true,
      contactFormEnabled: false,
      registrationEnabled: true,
      publicApiEnabled: true,
      askAcquisitionSource: false,
      domains: ["BOOKS", "MUSIC", "BOARDGAMES"],
      adminMfaEnforced: false,
      version: "9.9.9",
      gitSha: "unknown",
      supportEmail: "",
      mailConfigured: false,
      termsUrl: "",
      privacyUrl: "",
      instanceName: "",
      welcomeMessage: "",
      redirectVisitorsEnabled: false,
    });
  });

  it("reports socialEnabled=false when the flag is unset", async () => {
    delete process.env.GIT_SHA;
    const { controller } = makeController({});
    await expect(controller.get()).resolves.toEqual({
      premiumFeaturesEnabled: false,
      socialEnabled: false,
      chatEnabled: false,
      gamificationEnabled: false,
      contactFormEnabled: false,
      registrationEnabled: true,
      publicApiEnabled: true,
      askAcquisitionSource: false,
      domains: ["BOOKS", "MUSIC", "BOARDGAMES"],
      adminMfaEnforced: false,
      version: "9.9.9",
      gitSha: "unknown",
      supportEmail: "",
      mailConfigured: false,
      termsUrl: "",
      privacyUrl: "",
      instanceName: "",
      welcomeMessage: "",
      redirectVisitorsEnabled: false,
    });
  });

  it("ignores an unreadable value, so the stored default applies", async () => {
    delete process.env.GIT_SHA;
    const { controller } = makeController({ SOCIAL_ENABLED: "maybe" });
    await expect(controller.get()).resolves.toEqual({
      premiumFeaturesEnabled: false,
      socialEnabled: false,
      chatEnabled: false,
      gamificationEnabled: false,
      contactFormEnabled: false,
      registrationEnabled: true,
      publicApiEnabled: true,
      askAcquisitionSource: false,
      domains: ["BOOKS", "MUSIC", "BOARDGAMES"],
      adminMfaEnforced: false,
      version: "9.9.9",
      gitSha: "unknown",
      supportEmail: "",
      mailConfigured: false,
      termsUrl: "",
      privacyUrl: "",
      instanceName: "",
      welcomeMessage: "",
      redirectVisitorsEnabled: false,
    });
  });

  it("reports registrationEnabled=false when REGISTRATION_ENABLED says so", async () => {
    delete process.env.GIT_SHA;
    const { controller } = makeController(
      { REGISTRATION_ENABLED: "false" },
      { accounts: 1 },
    );
    await expect(controller.get()).resolves.toEqual({
      premiumFeaturesEnabled: false,
      socialEnabled: false,
      chatEnabled: false,
      gamificationEnabled: false,
      contactFormEnabled: false,
      registrationEnabled: false,
      publicApiEnabled: true,
      askAcquisitionSource: false,
      domains: ["BOOKS", "MUSIC", "BOARDGAMES"],
      adminMfaEnforced: false,
      version: "9.9.9",
      gitSha: "unknown",
      supportEmail: "",
      mailConfigured: false,
      termsUrl: "",
      privacyUrl: "",
      instanceName: "",
      welcomeMessage: "",
      redirectVisitorsEnabled: false,
    });
  });

  it("reports registrationEnabled=false when the flag is unset and accounts exist", async () => {
    const { controller } = makeController({}, { accounts: 1 });
    await expect(controller.get()).resolves.toMatchObject({
      registrationEnabled: false,
    });
  });

  it("reports registrationEnabled=true when the flag is unset and no account exists yet", async () => {
    delete process.env.GIT_SHA;
    const { controller } = makeController({});
    await expect(controller.get()).resolves.toEqual({
      premiumFeaturesEnabled: false,
      socialEnabled: false,
      chatEnabled: false,
      gamificationEnabled: false,
      contactFormEnabled: false,
      registrationEnabled: true,
      publicApiEnabled: true,
      askAcquisitionSource: false,
      domains: ["BOOKS", "MUSIC", "BOARDGAMES"],
      adminMfaEnforced: false,
      version: "9.9.9",
      gitSha: "unknown",
      supportEmail: "",
      mailConfigured: false,
      termsUrl: "",
      privacyUrl: "",
      instanceName: "",
      welcomeMessage: "",
      redirectVisitorsEnabled: false,
    });
  });

  it("reports adminMfaEnforced=true only when NODE_ENV is exactly production", async () => {
    delete process.env.GIT_SHA;
    const { controller } = makeController({ NODE_ENV: "production" });
    await expect(controller.get()).resolves.toEqual({
      premiumFeaturesEnabled: false,
      socialEnabled: false,
      chatEnabled: false,
      gamificationEnabled: false,
      contactFormEnabled: false,
      registrationEnabled: true,
      publicApiEnabled: true,
      askAcquisitionSource: false,
      domains: ["BOOKS", "MUSIC", "BOARDGAMES"],
      adminMfaEnforced: true,
      version: "9.9.9",
      gitSha: "unknown",
      supportEmail: "",
      mailConfigured: false,
      termsUrl: "",
      privacyUrl: "",
      instanceName: "",
      welcomeMessage: "",
      redirectVisitorsEnabled: false,
    });
  });

  it("reports loomkeep.app's support mailbox: configured, else its own", async () => {
    const configured = makeController({
      MAIL_SUPPORT_ADDRESS: " support@instance.example ",
      WEB_ORIGIN: "https://loomkeep.app",
    });
    await expect(configured.controller.get()).resolves.toMatchObject({
      supportEmail: "support@instance.example",
    });
    const hosted = makeController({ WEB_ORIGIN: "https://loomkeep.app" });
    await expect(hosted.controller.get()).resolves.toMatchObject({
      supportEmail: "contact@loomkeep.app",
    });
  });

  it("truncates GIT_SHA to 7 characters", async () => {
    process.env.GIT_SHA = "a1b2c3d4e5f6";
    const { controller } = makeController({});
    await expect(controller.get()).resolves.toEqual({
      premiumFeaturesEnabled: false,
      socialEnabled: false,
      chatEnabled: false,
      gamificationEnabled: false,
      contactFormEnabled: false,
      registrationEnabled: true,
      publicApiEnabled: true,
      askAcquisitionSource: false,
      domains: ["BOOKS", "MUSIC", "BOARDGAMES"],
      adminMfaEnforced: false,
      version: "9.9.9",
      gitSha: "a1b2c3d",
      supportEmail: "",
      mailConfigured: false,
      termsUrl: "",
      privacyUrl: "",
      instanceName: "",
      welcomeMessage: "",
      redirectVisitorsEnabled: false,
    });
  });

  it("offers the contact form only when the mail service can reach a support mailbox", async () => {
    await expect(
      makeController({}, { contact: true }).controller.get(),
    ).resolves.toMatchObject({ contactFormEnabled: true });
    await expect(makeController({}).controller.get()).resolves.toMatchObject({
      contactFormEnabled: false,
    });
  });
});
