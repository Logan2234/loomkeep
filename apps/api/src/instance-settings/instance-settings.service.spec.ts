import { DEFAULT_INSTANCE_SETTINGS } from "@loomkeep/shared/contracts";
import type { ConfigService } from "@nestjs/config";
import { vi } from "vitest";
import type { PrismaService } from "../prisma/prisma.service";
import { InstanceSettingsService } from "./instance-settings.service";
import {
  hasUiV2,
  setStoredInstanceSettings,
  setStoredUiV2Emails,
} from "./instance-settings.store";

function setup(env: Record<string, string> = {}, { stored = true } = {}) {
  let row = {
    id: 1,
    ...DEFAULT_INSTANCE_SETTINGS,
    uiV2Emails: "",
    updatedAt: new Date(),
  };
  const prisma = {
    user: {
      count: vi.fn(
        ({ where }: { where: { enabledDomains: { has: string } } }) =>
          Promise.resolve(where.enabledDomains.has === "MEDIA" ? 7 : 2),
      ),
    },
    instanceSettings: {
      findUnique: vi.fn(() => Promise.resolve(stored ? row : null)),
      create: vi.fn(({ data }: { data: object }) => {
        row = { ...row, ...data };
        return Promise.resolve(row);
      }),
      findUniqueOrThrow: vi.fn(() => Promise.resolve(row)),
      update: vi.fn(({ data }: { data: object }) => {
        row = { ...row, ...data };
        return Promise.resolve(row);
      }),
      upsert: vi.fn(({ update }: { update: object }) => {
        row = { ...row, ...update };
        return Promise.resolve(row);
      }),
    },
  };
  const config = {
    get: vi.fn((key: string) => env[key]),
  } as unknown as ConfigService;
  const service = new InstanceSettingsService(
    prisma as unknown as PrismaService,
    config,
  );
  return { service, prisma };
}

describe("InstanceSettingsService", () => {
  afterEach(() => {
    setStoredInstanceSettings(DEFAULT_INSTANCE_SETTINGS);
    setStoredUiV2Emails("");
  });

  it("gives the V2 to the listed emails, however they are typed", async () => {
    const { service } = setup();
    await service.onModuleInit();

    const stored = await service.setUiV2Emails(
      " Alice@Example.com,bob@example.com , alice@example.com,",
    );

    expect(stored).toBe("alice@example.com, bob@example.com");
    expect(await service.uiV2Emails()).toBe(stored);
    expect(hasUiV2("ALICE@example.com")).toBe(true);
    expect(hasUiV2("carol@example.com")).toBe(false);

    await service.setUiV2Emails("");
    expect(hasUiV2("alice@example.com")).toBe(false);
  });

  it("serves the stored row, saved changes included", async () => {
    const { service } = setup();
    await service.onModuleInit();

    expect(service.get("socialEnabled")).toBe(false);
    await service.update({ socialEnabled: true, apiRateLimitFree: 120 });

    expect(service.get("socialEnabled")).toBe(true);
    expect(service.get("apiRateLimitFree")).toBe(120);
  });

  it("starts a new instance closed to sign-ups, and leaves an existing one as it was", async () => {
    const existing = setup();
    existing.prisma.instanceSettings.findUnique.mockResolvedValueOnce({
      id: 1,
      ...DEFAULT_INSTANCE_SETTINGS,
      registrationEnabled: true,
      uiV2Emails: "",
      updatedAt: new Date(),
    });
    await existing.service.onModuleInit();
    expect(existing.service.get("registrationEnabled")).toBe(true);

    // The stored settings are process-wide: a fresh boot starts from defaults.
    setStoredInstanceSettings(DEFAULT_INSTANCE_SETTINGS);
    const fresh = setup({}, { stored: false });
    await fresh.service.onModuleInit();
    expect(fresh.service.get("registrationEnabled")).toBe(false);
  });

  it("creates the row from the env vars of its first boot, so dropping them later changes nothing", async () => {
    const { service, prisma } = setup(
      { SOCIAL_ENABLED: "true", API_RATE_LIMIT_FREE: "30" },
      { stored: false },
    );
    await service.onModuleInit();

    expect(prisma.instanceSettings.create).toHaveBeenCalledWith({
      data: {
        id: 1,
        ...DEFAULT_INSTANCE_SETTINGS,
        socialEnabled: true,
        apiRateLimitFree: 30,
      },
    });
  });

  it("lets a set env var win and reports the setting as locked", async () => {
    const { service } = setup({
      SOCIAL_ENABLED: "true",
      API_RATE_LIMIT_FREE: "30",
    });
    await service.onModuleInit();

    expect(service.toDto()).toEqual({
      values: {
        ...DEFAULT_INSTANCE_SETTINGS,
        socialEnabled: true,
        apiRateLimitFree: 30,
      },
      lockedBy: {
        socialEnabled: "SOCIAL_ENABLED",
        apiRateLimitFree: "API_RATE_LIMIT_FREE",
      },
      missingEnv: {
        mediaDomainEnabled: ["TMDB_API_TOKEN"],
        gamesDomainEnabled: ["TWITCH_CLIENT_ID", "TWITCH_CLIENT_SECRET"],
        podcastsDomainEnabled: [
          "PODCASTINDEX_API_KEY",
          "PODCASTINDEX_API_SECRET",
        ],
      },
    });
  });

  it("refuses to change a setting an env var pins", async () => {
    const { service, prisma } = setup({ REGISTRATION_ENABLED: "false" });
    await service.onModuleInit();

    await expect(
      service.update({ registrationEnabled: true }),
    ).rejects.toMatchObject({ code: "admin.setting_locked_by_env" });
    expect(prisma.instanceSettings.upsert).not.toHaveBeenCalled();
  });

  it("refuses a change that would leave the instance without a domain", async () => {
    // No catalogue key: media, games and podcasts are off already, whatever their toggle.
    const { service, prisma } = setup();
    await service.onModuleInit();

    await service.update({ booksDomainEnabled: false });
    await expect(
      service.update({ musicDomainEnabled: false }),
    ).rejects.toMatchObject({ code: "admin.no_domain_left" });
    expect(prisma.instanceSettings.upsert).toHaveBeenCalledTimes(1);
  });

  it("counts, for each domain, the accounts that keep it enabled", async () => {
    const { service } = setup();

    await expect(service.domainAccounts()).resolves.toEqual({
      MEDIA: 7,
      GAMES: 2,
      BOOKS: 2,
      MUSIC: 2,
      PODCASTS: 2,
    });
  });

  it("keeps the env-era parsing: registration open unless exactly false", async () => {
    const { service } = setup({ REGISTRATION_ENABLED: "1" });

    expect(service.get("registrationEnabled")).toBe(true);
  });
});
