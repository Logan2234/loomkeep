import type { ConfigService } from "@nestjs/config";
import { vi, type Mock } from "vitest";
import type { PrismaService } from "../prisma/prisma.service";
import { SelfHostSurveyService } from "./self-host-survey.service";

const DAY_MS = 24 * 60 * 60 * 1000;

function make({ webOrigin = "https://loomkeep.app" } = {}) {
  const prisma = {
    selfHostSurveyResponse: {
      create: vi.fn((args) => args),
      findMany: vi.fn().mockResolvedValue([]),
    },
    selfHostSurveyContact: {
      upsert: vi.fn((args) => args),
      deleteMany: vi.fn((args) => args),
      findMany: vi.fn().mockResolvedValue([]),
    },
    $transaction: vi.fn().mockResolvedValue([]),
  } as unknown as PrismaService;
  const config = {
    get: (key: string) => (key === "WEB_ORIGIN" ? webOrigin : undefined),
  } as unknown as ConfigService;

  return { service: new SelfHostSurveyService(prisma, config), prisma };
}

describe("SelfHostSurveyService.record", () => {
  it("keeps the answers and the address in tables that don't point at each other", async () => {
    const { service, prisma } = make();

    await service.record({
      audience: "FAMILY",
      reasons: ["PRIVACY"],
      missing: " OIDC ",
      email: "Camille@Example.org",
      version: "1.17.0",
      locale: "fr",
    });

    const [{ data }] = (prisma.selfHostSurveyResponse.create as Mock).mock
      .calls[0];
    expect(data).toEqual({
      audience: "FAMILY",
      hosting: null,
      source: null,
      reasons: ["PRIVACY"],
      media: [],
      previousTools: [],
      missing: "OIDC",
      version: "1.17.0",
      locale: "fr",
    });
    expect(JSON.stringify(data)).not.toContain("camille");
    expect(prisma.selfHostSurveyContact.upsert).toHaveBeenCalledWith({
      where: { email: "camille@example.org" },
      create: { email: "camille@example.org" },
      update: {},
    });
  });

  it("stores no contact without an address", async () => {
    const { service, prisma } = make();

    await service.record({ audience: "SELF", version: "1.17.0" });

    expect(prisma.selfHostSurveyContact.upsert).not.toHaveBeenCalled();
  });

  it("purges the addresses left more than a year ago", async () => {
    const { service, prisma } = make();

    await service.record({ audience: "SELF", version: "1.17.0" });

    const [purge] = (prisma.selfHostSurveyContact.deleteMany as Mock).mock
      .calls[0];
    const cutoff = purge.where.day.lt as Date;
    expect(Date.now() - cutoff.getTime()).toBeCloseTo(365 * DAY_MS, -4);
  });
});

describe("SelfHostSurveyService.summary", () => {
  it("only exists on loomkeep.app", async () => {
    const { service, prisma } = make({
      webOrigin: "https://media.example.org",
    });

    await expect(service.summary()).resolves.toBeNull();
    expect(prisma.selfHostSurveyResponse.findMany).not.toHaveBeenCalled();
  });

  it("totals what was received", async () => {
    const { service, prisma } = make();
    (prisma.selfHostSurveyResponse.findMany as Mock).mockResolvedValue([
      {
        day: new Date("2026-12-05"),
        audience: "FAMILY",
        hosting: null,
        source: null,
        reasons: [],
        media: [],
        previousTools: [],
        missing: null,
        version: "1.17.0",
        locale: "fr",
      },
    ]);

    await expect(service.summary()).resolves.toMatchObject({
      total: 1,
      audience: [{ value: "FAMILY", count: 1 }],
    });
  });
});
