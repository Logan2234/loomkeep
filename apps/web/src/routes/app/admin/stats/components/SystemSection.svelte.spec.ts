import type { AdminSystemSectionDto } from "#lib/api/generated/contracts.js";
import { m } from "#lib/paraglide/messages.js";
import { renderWithQuery } from "#lib/test/render.js";
import { screen } from "@testing-library/svelte";
import { describe, expect, it } from "vitest";
import SystemSection from "./SystemSection.svelte";

function stats(
  selfHostedInstances: AdminSystemSectionDto["selfHostedInstances"],
): AdminSystemSectionDto {
  return {
    generatedAt: "2026-11-19T08:00:00.000Z",
    providerCalls: [],
    ops: {
      notificationsTotal: 0,
      pushSubscriptions: 0,
      failedLogins24h: 0,
      lastBackup: null,
    },
    selfHostedInstances,
    selfHostSurvey: null,
  };
}

const survey: NonNullable<AdminSystemSectionDto["selfHostSurvey"]> = {
  total: 3,
  audience: [{ value: "FAMILY", count: 2 }],
  hosting: [{ value: "NAS", count: 3 }],
  source: [],
  reasons: [],
  media: [],
  previousTools: [],
  locales: [{ value: "fr", count: 3 }],
  missing: [{ day: "2026-12-07", text: "Plex sync please", version: "1.20.0" }],
  contacts: [{ day: "2026-12-07", email: "me@example.com" }],
};

describe("SystemSection", () => {
  it("counts the self-hosted instances by version on the hosted instance", () => {
    renderWithQuery(SystemSection, {
      stats: stats({
        active30d: 7,
        versions: [
          { version: "1.15.0", instances: 5 },
          { version: "1.14.0", instances: 2 },
        ],
      }),
    });

    expect(
      screen.getByRole("heading", { name: m.admin_system_instances_title() }),
    ).toBeTruthy();
    expect(screen.getByText("7")).toBeTruthy();
    expect(screen.getByText("1.15.0")).toBeTruthy();
    expect(screen.getByText("1.14.0")).toBeTruthy();
  });

  it("says so before any instance has checked in", () => {
    renderWithQuery(SystemSection, {
      stats: stats({ active30d: 0, versions: [] }),
    });

    expect(screen.getByText(m.admin_system_instances_empty())).toBeTruthy();
  });

  it("shows no instance card on a self-host", () => {
    renderWithQuery(SystemSection, { stats: stats(null) });

    expect(
      screen.queryByRole("heading", { name: m.admin_system_instances_title() }),
    ).toBeNull();
  });

  it("reads the survey answers in words on the hosted instance", () => {
    renderWithQuery(SystemSection, {
      stats: { ...stats(null), selfHostSurvey: survey },
    });

    expect(
      screen.getByRole("heading", { name: m.admin_survey_stats_title() }),
    ).toBeTruthy();
    expect(screen.getByText(m.admin_survey_audience_family())).toBeTruthy();
    expect(screen.getByText(m.admin_survey_hosting_nas())).toBeTruthy();
    expect(screen.getByText(/Plex sync please/)).toBeTruthy();
    expect(screen.getByText(/me@example.com/)).toBeTruthy();
  });

  it("says so before any survey answer", () => {
    renderWithQuery(SystemSection, {
      stats: {
        ...stats(null),
        selfHostSurvey: { ...survey, total: 0, missing: [], contacts: [] },
      },
    });

    expect(screen.getByText(m.admin_survey_stats_empty())).toBeTruthy();
  });

  it("shows no survey card on a self-host", () => {
    renderWithQuery(SystemSection, { stats: stats(null) });

    expect(
      screen.queryByRole("heading", { name: m.admin_survey_stats_title() }),
    ).toBeNull();
  });
});
