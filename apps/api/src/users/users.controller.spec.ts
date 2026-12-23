import { vi } from "vitest";
import type { ScheduledDeletionService } from "../account/scheduled-deletion.service";
import type { JwtPayload } from "../auth/decorators/current-user.decorator";
import { fakeReply } from "../test-utils/fake-reply";
import type { AccountDataOverviewService } from "./account-data-overview.service";
import { AccountDeletionSummaryService } from "./account-deletion-summary.service";
import { UsersController } from "./users.controller";
import type { UsersService } from "./users.service";

// The controller is a pure HTTP adapter over UsersService — business-logic
// coverage (email change, password rules, avatar validation, deletion
// summary, etc.) lives in users.service.spec.ts. This only checks that each
// route delegates to the right service method with the right arguments.
function jwtPayload(sub: string): JwtPayload {
  return { sub, email: `${sub}@example.com` };
}

function makeController() {
  const users = {
    getMe: vi.fn(),
    getMyProfile: vi.fn(),
    getWidgetToken: vi.fn(),
    getAvatar: vi.fn().mockResolvedValue({
      avatar: Buffer.from("img"),
      avatarMimeType: "image/png",
    }),
    uploadAvatar: vi.fn(),
    deleteAvatar: vi.fn(),
    exportData: vi.fn(),
    exportCsv: vi.fn(),
    getMyEntitlement: vi.fn(),
    completeOnboarding: vi.fn(),
    acceptTerms: vi.fn(),
    updateMe: vi.fn(),
    changeEmail: vi.fn(),
    confirmEmailChange: vi.fn(),
    changePassword: vi.fn(),
    checkUsernameAvailability: vi.fn(),
    updateUsername: vi.fn(),
  } as unknown as UsersService;
  const deletionSummaries = {
    deletionSummary: vi.fn(),
  } as unknown as AccountDeletionSummaryService;
  const scheduledDeletions = {
    schedule: vi.fn(),
    cancel: vi.fn(),
    cancelWithToken: vi.fn(),
  } as unknown as ScheduledDeletionService;
  const dataOverview = {
    overview: vi.fn(),
  } as unknown as AccountDataOverviewService;
  return {
    controller: new UsersController(
      users,
      deletionSummaries,
      {} as never,
      scheduledDeletions,
      dataOverview,
    ),
    users,
    deletionSummaries,
    scheduledDeletions,
    dataOverview,
  };
}

describe("UsersController — delegation to UsersService", () => {
  const userId = "user-1";
  const payload = jwtPayload(userId);

  it("getMe", () => {
    const { controller, users } = makeController();
    void controller.getMe(payload);
    expect(users.getMe).toHaveBeenCalledWith(userId);
  });

  it("getMyProfile", () => {
    const { controller, users } = makeController();
    void controller.getMyProfile(payload);
    expect(users.getMyProfile).toHaveBeenCalledWith(userId);
  });

  it("getWidgetToken", () => {
    const { controller, users } = makeController();
    void controller.getWidgetToken(payload);
    expect(users.getWidgetToken).toHaveBeenCalledWith(userId, payload.email);
  });

  it("getAvatar streams the resolved buffer with the public-image headers", async () => {
    const { controller, users } = makeController();
    const reply = fakeReply(true).reply;

    await controller.getAvatar("target-id", reply);

    expect(users.getAvatar).toHaveBeenCalledWith("target-id");
    expect(reply.type).toHaveBeenCalledWith("image/png");
    expect(reply.send).toHaveBeenCalledWith(Buffer.from("img"));
  });

  it("uploadAvatar", () => {
    const { controller, users } = makeController();
    const dto = { mimeType: "image/png", data: "abc" } as const;
    void controller.uploadAvatar(payload, dto);
    expect(users.uploadAvatar).toHaveBeenCalledWith(userId, dto);
  });

  it("deleteAvatar", () => {
    const { controller, users } = makeController();
    void controller.deleteAvatar(payload);
    expect(users.deleteAvatar).toHaveBeenCalledWith(userId);
  });

  it("exportData", () => {
    const { controller, users } = makeController();
    void controller.exportData(payload);
    expect(users.exportData).toHaveBeenCalledWith(userId);
  });

  it("exportCsv", () => {
    const { controller, users } = makeController();
    void controller.exportCsv(payload, "MEDIA");
    expect(users.exportCsv).toHaveBeenCalledWith(userId, "MEDIA");
  });

  it("getMyEntitlement", () => {
    const { controller, users } = makeController();
    void controller.getMyEntitlement(payload);
    expect(users.getMyEntitlement).toHaveBeenCalledWith(userId);
  });

  it("completeOnboarding", () => {
    const { controller, users } = makeController();
    void controller.completeOnboarding(payload);
    expect(users.completeOnboarding).toHaveBeenCalledWith(userId);
  });

  it("acceptTerms", () => {
    const { controller, users } = makeController();
    void controller.acceptTerms(payload);
    expect(users.acceptTerms).toHaveBeenCalledWith(userId);
  });

  it("updateMe", () => {
    const { controller, users } = makeController();
    const dto = { displayName: "Alice" };
    void controller.updateMe(payload, dto);
    expect(users.updateMe).toHaveBeenCalledWith(userId, dto);
  });

  it("changeEmail", () => {
    const { controller, users } = makeController();
    const dto = { newEmail: "new@example.com", currentPassword: "pw" };
    void controller.changeEmail(payload, dto);
    expect(users.changeEmail).toHaveBeenCalledWith(userId, dto);
  });

  it("confirmEmailChange", () => {
    const { controller, users } = makeController();
    const dto = { code: "123456" };
    void controller.confirmEmailChange(payload, dto, "some-ua");
    expect(users.confirmEmailChange).toHaveBeenCalledWith(
      userId,
      dto,
      "some-ua",
    );
  });

  it("changePassword", () => {
    const { controller, users } = makeController();
    const dto = { currentPassword: "old", newPassword: "new" };
    void controller.changePassword(payload, dto, "some-ua");
    expect(users.changePassword).toHaveBeenCalledWith(userId, dto, "some-ua");
  });

  it("deletionSummary", () => {
    const { controller, deletionSummaries } = makeController();
    void controller.deletionSummary(payload);
    expect(deletionSummaries.deletionSummary).toHaveBeenCalledWith(userId);
  });

  it("dataOverviewOf", () => {
    const { controller, dataOverview } = makeController();
    void controller.dataOverviewOf(payload);
    expect(dataOverview.overview).toHaveBeenCalledWith(userId);
  });

  it("scheduleDeletion", () => {
    const { controller, scheduledDeletions } = makeController();
    void controller.scheduleDeletion(payload, { reason: "PRIVACY" });
    expect(scheduledDeletions.schedule).toHaveBeenCalledWith(userId, "PRIVACY");
  });

  it("cancelDeletion", () => {
    const { controller, scheduledDeletions } = makeController();
    void controller.cancelDeletion(payload);
    expect(scheduledDeletions.cancel).toHaveBeenCalledWith(userId);
  });

  it("cancelDeletionWithToken", () => {
    const { controller, scheduledDeletions } = makeController();
    void controller.cancelDeletionWithToken({ token: "t" });
    expect(scheduledDeletions.cancelWithToken).toHaveBeenCalledWith("t");
  });

  it("checkUsernameAvailability", () => {
    const { controller, users } = makeController();
    void controller.checkUsernameAvailability(payload, "alice");
    expect(users.checkUsernameAvailability).toHaveBeenCalledWith(
      userId,
      "alice",
    );
  });

  it("updateUsername", () => {
    const { controller, users } = makeController();
    const dto = { username: "alice2" };
    void controller.updateUsername(payload, dto);
    expect(users.updateUsername).toHaveBeenCalledWith(userId, dto);
  });
});
