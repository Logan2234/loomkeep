import type { UserDto } from "#lib/api/generated/contracts.js";
import { apiUrl, server } from "#lib/test/msw.js";
import { renderWithQuery } from "#lib/test/render.js";
import UserListToggleProbe from "#lib/test/UserListToggleProbe.svelte";
import { LISTEN_SERVICES } from "@loomkeep/shared/contracts";
import { screen, waitFor } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { auth } from "./auth.svelte";

const [first, second, third] = LISTEN_SERVICES;

let serverUser: UserDto;
let bodies: Partial<UserDto>[];
/** Settles the pending PATCHes one at a time, oldest first. */
let pending: ((status: number) => void)[];

const tap = (name: string) =>
  userEvent.click(screen.getByRole("button", { name }));
const shown = (label: string) => screen.getByLabelText(label).textContent;

const settleNext = async (status = 200) => {
  await waitFor(() => expect(pending.length).toBeGreaterThan(0));
  pending.shift()!(status);
};

beforeEach(() => {
  serverUser = {
    enabledDomains: ["MEDIA"],
    listenServices: [],
    watchProviderIds: [],
  } as unknown as UserDto;
  auth.user = structuredClone(serverUser);
  bodies = [];
  pending = [];
  server.use(
    http.patch(apiUrl("/users/me"), async ({ request }) => {
      const body = (await request.json()) as Partial<UserDto>;
      bodies.push(body);
      const status = await new Promise<number>((resolve) =>
        pending.push(resolve),
      );
      if (status !== 200) return HttpResponse.json({}, { status });
      serverUser = { ...serverUser, ...body };
      return HttpResponse.json(serverUser);
    }),
  );
});

afterEach(() => {
  for (const settle of pending) settle(200);
  auth.user = null;
});

describe.each([
  {
    label: "domains",
    field: "enabledDomains",
    taps: ["GAMES", "BOOKS", "MUSIC"],
    start: ["MEDIA"],
  },
  {
    label: "services",
    field: "listenServices",
    taps: [first, second, third],
    start: [],
  },
  {
    label: "providers",
    field: "watchProviderIds",
    taps: ["1", "2", "3"],
    start: [],
  },
])("$label toggle", ({ label, field, taps, start }) => {
  const sorted = (list: unknown) => [...(list as unknown[])].map(String).sort();
  const shownList = () => sorted(shown(label)!.split(",").filter(Boolean));

  it("applies a burst of taps at once and saves its last state after the first", async () => {
    renderWithQuery(UserListToggleProbe, {});

    for (const name of taps) await tap(name);
    const all = sorted([...start, ...taps]);
    expect(shownList()).toEqual(all);
    await waitFor(() => expect(bodies).toHaveLength(1));

    await settleNext();
    // The answer to the first tap must not undo the two made meanwhile.
    await waitFor(() => expect(bodies).toHaveLength(2));
    expect(shownList()).toEqual(all);

    await settleNext();
    await waitFor(() =>
      expect(sorted(serverUser[field as keyof UserDto])).toEqual(all),
    );
    expect(sorted(bodies[0][field as keyof UserDto])).toEqual(
      sorted([...start, taps[0]]),
    );
    expect(bodies).toHaveLength(2);
    expect(shownList()).toEqual(all);
  });

  it("comes back to the last saved list when a save fails", async () => {
    renderWithQuery(UserListToggleProbe, {});

    await tap(taps[0]);
    await tap(taps[1]);
    await settleNext();
    await settleNext(500);

    expect(await screen.findByRole("alert")).toBeTruthy();
    expect(shownList()).toEqual(sorted([...start, taps[0]]));
  });

  it("removes what was picked", async () => {
    renderWithQuery(UserListToggleProbe, {});

    await tap(taps[0]);
    await settleNext();
    await tap(taps[0]);

    await waitFor(() => expect(shownList()).toEqual(sorted(start)));
  });
});

it("refuses to turn the last domain off", async () => {
  renderWithQuery(UserListToggleProbe, {});

  await tap("MEDIA");

  expect(shown("domains")).toBe("MEDIA");
  expect(bodies).toHaveLength(0);
});

it("keeps the music services in display order", async () => {
  renderWithQuery(UserListToggleProbe, {});

  await tap(second);
  await tap(first);

  expect(shown("services")).toBe([first, second].join());
});
