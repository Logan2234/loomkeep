import { INestApplication } from "@nestjs/common";
import { App } from "supertest/types";
import type { InstanceSurveyReceiveRequestDto } from "../src/admin/dto/instance-survey-answers-request.dto";
import { InstanceSurveyService } from "../src/admin/instance-survey.service";
import { SelfHostSurveyService } from "../src/admin/self-host-survey.service";
import type { PrismaService } from "../src/prisma/prisma.service";
import { createE2eApp } from "./e2e-app";

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * The "Thanks for hosting Loomkeep" survey against the real tables: the dates
 * that decide what an administrator is offered, and the two tables a received
 * answer is split into.
 */
describe("Instance survey (e2e)", () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let survey: InstanceSurveyService;
  let receiver: SelfHostSurveyService;

  beforeAll(async () => {
    ({ app, prisma } = await createE2eApp());
    survey = app.get(InstanceSurveyService);
    receiver = app.get(SelfHostSurveyService);
    await prisma.instanceSurvey.deleteMany();
    await prisma.selfHostSurveyResponse.deleteMany();
    await prisma.selfHostSurveyContact.deleteMany();
  });

  afterAll(async () => {
    await app.close();
  });

  it("walks an instance from waiting to dialog, row and link", async () => {
    await expect(survey.state()).resolves.toEqual({ state: "none" });

    await prisma.instanceSurvey.update({
      where: { id: 1 },
      data: { createdAt: new Date(Date.now() - 4 * DAY_MS) },
    });
    await expect(survey.state()).resolves.toEqual({ state: "modal" });

    await survey.markShown();
    await survey.markShown();
    await expect(survey.state()).resolves.toEqual({ state: "row" });

    await survey.dismiss();
    await expect(survey.state()).resolves.toEqual({ state: "link" });
  });

  it("offers nothing again once the answers went through", async () => {
    await prisma.instanceSurvey.update({
      where: { id: 1 },
      data: { answeredAt: new Date() },
    });

    await expect(survey.state()).resolves.toEqual({ state: "none" });
    await expect(
      survey.submit("nobody", { audience: "SELF" }),
    ).rejects.toMatchObject({ status: 409 });
  });

  it("splits a received answer from its address, and keeps one address once", async () => {
    const answers: InstanceSurveyReceiveRequestDto = {
      audience: "FAMILY",
      reasons: ["PRIVACY", "FREE"],
      missing: "OIDC",
      email: "Camille@Example.org",
      version: "1.17.0",
      locale: "fr",
    };

    await receiver.record(answers);
    await receiver.record({ ...answers, audience: "SELF" });

    const responses = await prisma.selfHostSurveyResponse.findMany();
    expect(responses).toHaveLength(2);
    expect(JSON.stringify(responses)).not.toMatch(/camille/i);
    await expect(prisma.selfHostSurveyContact.findMany()).resolves.toEqual([
      expect.objectContaining({ email: "camille@example.org" }),
    ]);
  });
});
