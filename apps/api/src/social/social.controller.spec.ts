import { vi } from "vitest";
import type { JwtPayload } from "../auth/decorators/current-user.decorator";
import type { ReportService } from "../reports/report.service";
import type { ActivityReactionService } from "./activity-reaction.service";
import type { ActivityService } from "./activity.service";
import type { FollowService } from "./follow.service";
import type { ProfileService } from "./profile.service";
import { SocialController } from "./social.controller";
import type { WorkFriendsService } from "./work-friends.service";

describe("SocialController activity reactions", () => {
  const user = { sub: "viewer-1" } as JwtPayload;
  const reactions = {
    react: vi.fn().mockResolvedValue(undefined),
    unreact: vi.fn().mockResolvedValue(undefined),
    reactors: vi.fn().mockResolvedValue([]),
  };
  const controller = new SocialController(
    {} as FollowService,
    {} as ProfileService,
    {} as ActivityService,
    reactions as unknown as ActivityReactionService,
    {} as ReportService,
    {} as WorkFriendsService,
  );

  it("reacts, takes back and lists reactors as the signed-in member", async () => {
    await controller.reactToActivity(user, "e1", { emote: "LOVE" });
    await controller.unreactToActivity(user, "e1");
    await controller.activityReactors(user, "e1");

    expect(reactions.react).toHaveBeenCalledWith("viewer-1", "e1", "LOVE");
    expect(reactions.unreact).toHaveBeenCalledWith("viewer-1", "e1");
    expect(reactions.reactors).toHaveBeenCalledWith("viewer-1", "e1");
  });
});
