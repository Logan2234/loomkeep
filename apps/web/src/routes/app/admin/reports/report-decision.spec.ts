import type { ReportDto } from "#lib/api/generated/contracts.js";
import { apiUrl, server } from "#lib/test/msw.js";
import { http, HttpResponse } from "msw";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import {
  choosesProfileMeasure,
  decisionFor,
  draftFor,
  suspensionEnd,
} from "./report-decision";

beforeAll(() => server.listen({ onUnhandledFrame: "error" }));
afterEach(() => server.resetHandlers());
afterAll(() => server.close());

const NOW = new Date("2026-12-01T12:00:00Z").getTime();
const report = (over: Partial<ReportDto> = {}) =>
  ({
    id: "r1",
    targetId: "u1",
    category: "HARASSMENT",
    motif: null,
    reason: "Insulting name",
    profilePart: "NAME",
    target: { label: "Bob" },
    ...over,
  }) as ReportDto;

/** Records what the decision sends, in order. */
function recordCalls() {
  const calls: { path: string; body: unknown }[] = [];
  server.use(
    http.all(apiUrl("/*"), async ({ request }) => {
      const text = await request.text();
      calls.push({
        path: `${request.method} ${new URL(request.url).pathname}`,
        body: text ? JSON.parse(text) : null,
      });
      return new HttpResponse(null, { status: 204 });
    }),
  );
  return calls;
}

describe("draftFor", () => {
  it("opens on the reported part, with the reporter's words", () => {
    expect(draftFor(report())).toMatchObject({
      reasonText: "Insulting name",
      legalBasis: "TOS_BREACH",
      removeAvatar: false,
      changeName: true,
      newDisplayName: "Bob",
      suspend: false,
      deleteAccount: false,
    });
  });
});

describe("suspensionEnd", () => {
  const draft = { ...draftFor(report()), suspend: true };

  it("counts the days chosen from now", () => {
    expect(suspensionEnd({ ...draft, suspendFor: "30" }, NOW)).toEqual(
      new Date("2026-12-31T12:00:00Z"),
    );
    expect(suspensionEnd({ ...draft, suspend: false }, NOW)).toBe(null);
  });

  it("refuses a custom end that is missing or past", () => {
    const custom = { ...draft, suspendFor: "custom" as const };

    expect(suspensionEnd(custom, NOW)).toBe(null);
    expect(suspensionEnd({ ...custom, suspendDate: "2026-11-30" }, NOW)).toBe(
      null,
    );
    expect(
      suspensionEnd({ ...custom, suspendDate: "2026-12-24" }, NOW),
    ).toEqual(new Date("2026-12-24T00:00"));
  });
});

describe("choosesProfileMeasure", () => {
  it("wants a name to change to, or any other measure", () => {
    const none = { ...draftFor(report()), changeName: false };

    expect(choosesProfileMeasure(none, null)).toBe(false);
    expect(
      choosesProfileMeasure(
        { ...none, changeName: true, newDisplayName: " " },
        null,
      ),
    ).toBe(false);
    expect(choosesProfileMeasure({ ...none, clearBio: true }, null)).toBe(true);
    expect(choosesProfileMeasure(none, new Date())).toBe(true);
  });
});

describe("decisionFor", () => {
  it("sends the profile measures chosen in one call", async () => {
    const calls = recordCalls();
    const draft = { ...draftFor(report()), newDisplayName: " Robert " };

    await decisionFor(report(), "profile", draft, new Date(NOW))();

    expect(calls).toHaveLength(1);
    expect(calls[0].body).toMatchObject({
      displayName: "Robert",
      removeAvatar: false,
      suspendUntil: "2026-12-01T12:00:00.000Z",
    });
  });

  it("deletes the account, then closes the report", async () => {
    const calls = recordCalls();

    await decisionFor(
      report(),
      "profile",
      { ...draftFor(report()), deleteAccount: true },
      null,
    )();

    expect(calls.map((call) => call.path)).toEqual([
      expect.stringMatching(/^DELETE .*\/admin\/users\/u1$/),
      expect.stringMatching(/\/admin\/reports\/r1/),
    ]);
  });

  it("names a clause only for a breach of the terms", async () => {
    const calls = recordCalls();
    const draft = { ...draftFor(report()), tosClause: "Conduct" };

    await decisionFor(report(), "take-down", draft, null)();
    await decisionFor(
      report(),
      "take-down",
      { ...draft, legalBasis: "ILLEGAL_CONTENT" },
      null,
    )();

    expect(calls[0].body).toMatchObject({ tosClause: "Conduct" });
    expect(calls[1].body).not.toHaveProperty("tosClause");
  });
});
