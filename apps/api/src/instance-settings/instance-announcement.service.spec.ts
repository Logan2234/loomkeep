import { ErrorCode } from "@loomkeep/shared/catalog";
import { vi } from "vitest";
import type { AppException } from "../common/app.exception";
import type { PrismaService } from "../prisma/prisma.service";
import type { UpdateAnnouncementRequestDto } from "./dto/announcement.dto";
import { InstanceAnnouncementService } from "./instance-announcement.service";

function setup() {
  const upsert = vi.fn(({ create }: { create: object }) =>
    Promise.resolve({ ...create, id: 1, updatedAt: new Date("2026-12-06") }),
  );
  const prisma = {
    instanceAnnouncement: {
      findUnique: vi.fn(() => Promise.resolve(null)),
      upsert,
      deleteMany: vi.fn(() => Promise.resolve({ count: 1 })),
    },
  };
  const service = new InstanceAnnouncementService(
    prisma as unknown as PrismaService,
  );
  return { service, prisma };
}

const custom: UpdateAnnouncementRequestDto = {
  template: "custom",
  severity: "info",
  placement: "all",
  dismissible: true,
  startsAt: null,
  endsAt: null,
  maintenanceStart: null,
  maintenanceEnd: null,
  texts: { en: "  Hello  ", fr: "" },
  href: null,
};

const maintenance: UpdateAnnouncementRequestDto = {
  ...custom,
  template: "maintenance_scheduled",
  texts: {},
  maintenanceStart: "2026-12-10T01:00:00Z",
  maintenanceEnd: "2026-12-10T03:00:00Z",
};

async function rejection(promise: Promise<unknown>) {
  return promise.then(
    () => null,
    (error: AppException) => error.code,
  );
}

describe("InstanceAnnouncementService", () => {
  it("has no announcement until one is saved", async () => {
    const { service } = setup();

    await expect(service.get()).resolves.toEqual({ announcement: null });
  });

  it("keeps the custom text trimmed, without the languages left empty", async () => {
    const { service } = setup();

    const { announcement } = await service.set(custom);

    expect(announcement?.texts).toEqual({ en: "Hello" });
  });

  it("drops what the chosen template does not use", async () => {
    const { service } = setup();

    const saved = await service.set({
      ...maintenance,
      texts: { en: "Ignored" },
    });
    const other = await service.set({
      ...custom,
      maintenanceStart: "2026-12-10T01:00:00Z",
      maintenanceEnd: "2026-12-10T03:00:00Z",
    });

    expect(saved.announcement).toMatchObject({ texts: {} });
    expect(other.announcement).toMatchObject({
      maintenanceStart: null,
      maintenanceEnd: null,
    });
  });

  it.each([
    ["a custom text without any language", { ...custom, texts: { en: " " } }],
    [
      "a language the app does not speak",
      { ...custom, texts: { de: "Hallo" } },
    ],
    ["a text over the limit", { ...custom, texts: { en: "x".repeat(281) } }],
    [
      "a maintenance without its window",
      { ...maintenance, maintenanceEnd: null },
    ],
    [
      "a maintenance ending before it starts",
      { ...maintenance, maintenanceEnd: "2026-12-10T00:00:00Z" },
    ],
    [
      "a display window ending before it starts",
      {
        ...custom,
        startsAt: "2026-12-10T00:00:00Z",
        endsAt: "2026-12-09T00:00:00Z",
      },
    ],
    ["a script as the link", { ...custom, href: "javascript:alert(1)" }],
    ["a protocol-relative link", { ...custom, href: "//evil.example" }],
  ])("refuses %s", async (_, request) => {
    const { service, prisma } = setup();

    await expect(rejection(service.set(request))).resolves.toBe(
      ErrorCode.AdminAnnouncementInvalid,
    );
    expect(prisma.instanceAnnouncement.upsert).not.toHaveBeenCalled();
  });

  it("accepts a site path or an https link", async () => {
    const { service } = setup();

    await expect(
      service.set({ ...custom, href: "/app/settings" }),
    ).resolves.toBeDefined();
    await expect(
      service.set({ ...custom, href: "https://status.example.com" }),
    ).resolves.toBeDefined();
  });

  it("removes the announcement", async () => {
    const { service, prisma } = setup();

    await service.clear();

    expect(prisma.instanceAnnouncement.deleteMany).toHaveBeenCalled();
  });
});
