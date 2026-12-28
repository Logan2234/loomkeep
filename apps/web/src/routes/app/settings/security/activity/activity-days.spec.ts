import type { AccountSecurityEventDto } from "#lib/api/generated/contracts.js";
import { expect, it } from "vitest";
import { activityDays } from "./activity-days";

const event = (
  type: AccountSecurityEventDto["type"],
  createdAt: string,
  userAgent = "Chrome",
): AccountSecurityEventDto => ({
  id: `${type}-${createdAt}`,
  type,
  createdAt,
  userAgent,
  detail: null,
  ip: null,
});

it("groups by day, and refused sign-ins in a row from one device", () => {
  const days = activityDays([
    event("NEW_DEVICE_LOGIN", "2026-12-23T12:00:00"),
    event("LOGIN_FAILED", "2026-12-22T12:22:00"),
    event("LOGIN_FAILED", "2026-12-22T12:21:00"),
    event("LOGIN_FAILED", "2026-12-22T12:20:00", "Firefox"),
    event("PASSWORD_CHANGED", "2026-12-22T09:00:00"),
    event("LOGIN_FAILED", "2026-12-22T08:00:00", "Firefox"),
  ]);

  expect(days.map((d) => d.day.getDate())).toEqual([23, 22]);
  expect(
    days[1].rows.map((r) => (r.kind === "refused" ? r.events.length : r.kind)),
  ).toEqual([2, 1, "event", 1]);
});
