import { ErrorCode } from "@loomkeep/shared/catalog";
import type { ConfigService } from "@nestjs/config";
import { vi, type Mock } from "vitest";
import type { PrismaService } from "../prisma/prisma.service";
import {
  INSTANCE_SURVEY_URL,
  InstanceSurveyService,
} from "./instance-survey.service";
import type { UpdateCheckService } from "./update-check.service";

const DAY_MS = 24 * 60 * 60 * 1000;
const INSTALLED = new Date("2026-12-01T10:00:00.000Z");
const FOUR_DAYS_LATER = new Date(INSTALLED.getTime() + 4 * DAY_MS);

function make({
  webOrigin = "https://media.example.org",
  row = {} as Record<string, Date | null>,
  claimed = 1,
} = {}) {
  const prisma = {
    instanceSurvey: {
      upsert: vi.fn().mockResolvedValue({
        createdAt: INSTALLED,
        shownAt: null,
        dismissedAt: null,
        answeredAt: null,
        ...row,
      }),
      updateMany: vi.fn().mockResolvedValue({ count: claimed }),
      update: vi.fn(),
    },
    user: {
      findUnique: vi.fn().mockResolvedValue({ locale: "fr" }),
    },
  } as unknown as PrismaService;
  const config = {
    get: (key: string) => (key === "WEB_ORIGIN" ? webOrigin : undefined),
  } as unknown as ConfigService;
  const updateCheck = {
    status: vi.fn().mockResolvedValue({ currentVersion: "1.17.0" }),
  } as unknown as UpdateCheckService;

  return {
    service: new InstanceSurveyService(prisma, config, updateCheck),
    prisma,
  };
}

describe("InstanceSurveyService.state", () => {
  it("starts the wait the first time anything asks", async () => {
    const { service, prisma } = make();

    await expect(service.state(INSTALLED)).resolves.toEqual({ state: "none" });
    expect(prisma.instanceSurvey.upsert).toHaveBeenCalledWith({
      where: { id: 1 },
      create: { id: 1 },
      update: {},
    });
  });

  it("offers the dialog after three days", async () => {
    const { service } = make();

    await expect(service.state(FOUR_DAYS_LATER)).resolves.toEqual({
      state: "modal",
    });
  });

  // loomkeep.app receives the answers, it doesn't give them.
  it("offers nothing on loomkeep.app", async () => {
    const { service, prisma } = make({ webOrigin: "https://loomkeep.app" });

    await expect(service.state(FOUR_DAYS_LATER)).resolves.toEqual({
      state: "none",
    });
    expect(prisma.instanceSurvey.upsert).not.toHaveBeenCalled();
  });
});

describe("InstanceSurveyService.markShown", () => {
  it("records the first display only", async () => {
    const { service, prisma } = make();

    await service.markShown(FOUR_DAYS_LATER);

    expect(prisma.instanceSurvey.updateMany).toHaveBeenCalledWith({
      where: { id: 1, shownAt: null },
      data: { shownAt: FOUR_DAYS_LATER },
    });
  });

  it("leaves a dialog nobody was offered yet alone", async () => {
    const { service, prisma } = make();

    await service.markShown(INSTALLED);

    expect(prisma.instanceSurvey.updateMany).not.toHaveBeenCalled();
  });
});

describe("on loomkeep.app", () => {
  it("records nothing, whether shown or dismissed", async () => {
    const { service, prisma } = make({ webOrigin: "https://loomkeep.app" });

    await service.markShown(FOUR_DAYS_LATER);
    await service.dismiss(FOUR_DAYS_LATER);

    expect(prisma.instanceSurvey.upsert).not.toHaveBeenCalled();
    expect(prisma.instanceSurvey.updateMany).not.toHaveBeenCalled();
  });
});

describe("InstanceSurveyService.dismiss", () => {
  it("never overwrites an answer or an earlier dismissal", async () => {
    const { service, prisma } = make();

    await service.dismiss(FOUR_DAYS_LATER);

    expect(prisma.instanceSurvey.updateMany).toHaveBeenCalledWith({
      where: { id: 1, answeredAt: null, dismissedAt: null },
      data: { dismissedAt: FOUR_DAYS_LATER },
    });
  });
});

describe("InstanceSurveyService.submit", () => {
  const fetchMock = vi.fn();

  beforeEach(() => {
    fetchMock.mockReset().mockResolvedValue({ ok: true });
    vi.stubGlobal("fetch", fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("sends the answers with the version and the language, then remembers it", async () => {
    const { service, prisma } = make();

    await service.submit("admin-1", {
      audience: "FAMILY",
      missing: " OIDC ",
      email: "Camille@Example.org",
    });

    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe(INSTANCE_SURVEY_URL);
    expect(JSON.parse(init.body)).toEqual({
      audience: "FAMILY",
      missing: "OIDC",
      email: "camille@example.org",
      version: "1.17.0",
      locale: "fr",
    });
    expect(prisma.instanceSurvey.updateMany).toHaveBeenCalledWith({
      where: { id: 1, answeredAt: null },
      data: { answeredAt: expect.any(Date) },
    });
  });

  it("sends nothing twice", async () => {
    const { service } = make({ claimed: 0 });

    await expect(
      service.submit("admin-1", { audience: "SELF" }),
    ).rejects.toMatchObject({ code: ErrorCode.AdminSurveyAlreadyAnswered });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("refuses an address with no answer", async () => {
    const { service } = make();

    await expect(
      service.submit("admin-1", { email: "a@b.fr" }),
    ).rejects.toMatchObject({ code: ErrorCode.ValidationFailed });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("gives the answer back when loomkeep.app doesn't take it", async () => {
    fetchMock.mockResolvedValue({ ok: false, status: 503 });
    const { service, prisma } = make();

    await expect(
      service.submit("admin-1", { audience: "SELF" }),
    ).rejects.toMatchObject({ code: ErrorCode.AdminSurveyNotSent });
    expect(prisma.instanceSurvey.update as Mock).toHaveBeenCalledWith({
      where: { id: 1 },
      data: { answeredAt: null },
    });
  });

  it("gives the answer back when loomkeep.app can't be reached", async () => {
    fetchMock.mockRejectedValue(new Error("getaddrinfo ENOTFOUND"));
    const { service, prisma } = make();

    await expect(
      service.submit("admin-1", { audience: "SELF" }),
    ).rejects.toMatchObject({ code: ErrorCode.AdminSurveyNotSent });
    expect(prisma.instanceSurvey.update).toHaveBeenCalled();
  });

  it("isn't asked on loomkeep.app", async () => {
    const { service } = make({ webOrigin: "https://loomkeep.app" });

    await expect(
      service.submit("admin-1", { audience: "SELF" }),
    ).rejects.toMatchObject({ code: ErrorCode.AdminSurveyUnavailable });
  });
});
