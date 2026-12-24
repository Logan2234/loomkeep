import { FeatureFlagsController } from "./feature-flags.controller";
import type { FeatureFlagsService } from "./feature-flags.service";

describe("FeatureFlagsController", () => {
  it("evaluates the V2 interface for the account's email, off by default", () => {
    const flags = { isEnabled: vi.fn().mockReturnValue(true) };
    const controller = new FeatureFlagsController(
      flags as unknown as FeatureFlagsService,
    );

    const mine = controller.getMine({
      sub: "user-1",
      email: "Alice@Example.com",
    });

    expect(mine).toEqual({ uiV2: true });
    expect(flags.isEnabled).toHaveBeenCalledWith("ui-v2", false, {
      userId: "user-1",
      email: "alice@example.com",
    });
  });
});
