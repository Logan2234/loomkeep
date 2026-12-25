import type { SecurityEventDto } from "#lib/api/generated/contracts.js";
import { describe, expect, it } from "vitest";
import { securityJournal } from "./security-journal";

let id = 0;
const event = (
  createdAt: string,
  type: SecurityEventDto["type"],
  identifier: string,
) => ({ id: String(id++), createdAt, type, identifier }) as SecurityEventDto;

const shape = (events: SecurityEventDto[]) =>
  securityJournal(events).map(({ lines }) => lines.map((l) => l.events.length));

describe("securityJournal", () => {
  it("folds a failure tried again, on the same account and the same day", () => {
    expect(
      shape([
        event("2026-12-22T12:22:00", "LOGIN_FAILED", "logan"),
        event("2026-12-22T12:21:00", "LOGIN_FAILED", "logan"),
        event("2026-12-22T09:00:00", "LOGIN_FAILED", "alice"),
        event("2026-12-21T23:00:00", "LOGIN_FAILED", "alice"),
      ]),
    ).toEqual([[2, 1], [1]]);
  });

  it("keeps apart what isn't a repeated failure, or was interrupted", () => {
    expect(
      shape([
        event("2026-12-22T12:00:00", "LOGIN_FAILED", "logan"),
        event("2026-12-22T11:00:00", "NEW_DEVICE_LOGIN", "logan"),
        event("2026-12-22T10:00:00", "NEW_DEVICE_LOGIN", "logan"),
        event("2026-12-22T09:00:00", "LOGIN_FAILED", "logan"),
      ]),
    ).toEqual([[1, 1, 1, 1]]);
  });
});
