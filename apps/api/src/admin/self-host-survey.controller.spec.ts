import { ErrorCode } from "@loomkeep/shared/catalog";
import { vi } from "vitest";
import { SelfHostSurveyController } from "./self-host-survey.controller";
import type { SelfHostSurveyService } from "./self-host-survey.service";

function make(receiver: boolean) {
  const surveys = {
    isReceiver: () => receiver,
    record: vi.fn().mockResolvedValue(undefined),
  } as unknown as SelfHostSurveyService;

  return { controller: new SelfHostSurveyController(surveys), surveys };
}

describe("SelfHostSurveyController", () => {
  it("stores what loomkeep.app receives", async () => {
    const { controller, surveys } = make(true);
    const dto = { audience: "SELF", version: "1.17.0" } as const;

    await controller.receive(dto);

    expect(surveys.record).toHaveBeenCalledWith(dto);
  });

  it("answers 404 on a self-host, which doesn't advertise the route", async () => {
    const { controller, surveys } = make(false);

    await expect(
      controller.receive({ version: "1.17.0" }),
    ).rejects.toMatchObject({ code: ErrorCode.AdminSurveysNotReceived });
    expect(surveys.record).not.toHaveBeenCalled();
  });
});
