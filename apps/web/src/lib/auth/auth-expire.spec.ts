import { describe, expect, it, vi } from "vitest";
import { auth } from "./auth.svelte";

// A session that died without a sign-out (expired, revoked elsewhere) left
// this device subscribed: a shared browser kept showing the previous
// account's notifications to whoever signed in next (audit 2026-11-17,
// BUG-09). Only locally: an API call would 401 and expire the session again.
const { forgetPushHere } = vi.hoisted(() => ({
  forgetPushHere: vi.fn(() => Promise.resolve()),
}));
vi.mock("../notifications/push", () => ({ forgetPushHere }));

describe("auth.expire", () => {
  it("forgets the account and unsubscribes this device from push", async () => {
    auth.user = { username: "qa" } as never;

    auth.expire();

    expect(auth.user).toBeNull();
    await vi.waitFor(() => expect(forgetPushHere).toHaveBeenCalledOnce());
  });
});
