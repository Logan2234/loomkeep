import { vi } from "vitest";
import { AdminInstanceSurveyController } from "./admin-instance-survey.controller";
import type { InstanceSurveyService } from "./instance-survey.service";

function make() {
  const survey = {
    state: vi.fn().mockResolvedValue({ state: "modal" }),
    markShown: vi.fn().mockResolvedValue(undefined),
    dismiss: vi.fn().mockResolvedValue(undefined),
    submit: vi.fn().mockResolvedValue(undefined),
  };
  return {
    controller: new AdminInstanceSurveyController(
      survey as unknown as InstanceSurveyService,
    ),
    survey,
  };
}

describe("AdminInstanceSurveyController", () => {
  it("gives the state of the survey", async () => {
    const { controller } = make();

    await expect(controller.state()).resolves.toEqual({ state: "modal" });
  });

  it("records that the dialog was shown", async () => {
    const { controller, survey } = make();

    await controller.shown();

    expect(survey.markShown).toHaveBeenCalledOnce();
  });

  it("records that the survey must not be offered again", async () => {
    const { controller, survey } = make();

    await controller.dismiss();

    expect(survey.dismiss).toHaveBeenCalledOnce();
  });

  it("sends the answers on behalf of the signed-in administrator", async () => {
    const { controller, survey } = make();
    const answers = { hosting: "NAS" } as const;

    await controller.submit({ sub: "admin-1" } as never, answers);

    expect(survey.submit).toHaveBeenCalledWith("admin-1", answers);
  });
});
