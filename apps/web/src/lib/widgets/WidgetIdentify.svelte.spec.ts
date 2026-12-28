import type { UserDto } from "#lib/api/generated/contracts.js";
import { auth } from "#lib/auth/auth.svelte.js";
import { onboardingReplay } from "#lib/onboarding/onboarding-replay.svelte.js";
import { layout } from "#lib/shell/layout.svelte.js";
import { apiUrl, server } from "#lib/test/msw.js";
import { renderWithQuery } from "#lib/test/render.js";
import { toast } from "#lib/ui/toast-store.svelte.js";
import { render, waitFor } from "@testing-library/svelte";
import { http, HttpResponse } from "msw";
import { createRawSnippet, flushSync } from "svelte";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import SidePanel from "../ui/SidePanel.svelte";
import WidgetIdentify from "./WidgetIdentify.svelte";

const instance = vi.hoisted(() => ({ hosted: false }));
vi.mock("#lib/shell/hosted.js", () => ({
  isHostedInstance: () => instance.hosted,
}));

vi.mock("$app/env/public", () => ({
  PUBLIC_QUACKBACK_URL: "https://feedback.example.com/",
}));

const body = createRawSnippet(() => ({ render: () => "<p>Discussion</p>" }));

let quackback: ReturnType<typeof vi.fn<(...args: unknown[]) => void>>;
const lastCommand = () => quackback.mock.calls.at(-1)?.[0];

beforeEach(() => {
  quackback = vi.fn<(...args: unknown[]) => void>();
  window.Quackback = quackback;
  layout.compact = false;
  auth.user = { id: "u1", onboardedAt: "2026-11-01T00:00:00.000Z" } as UserDto;
});

afterEach(() => {
  instance.hosted = false;
  delete window.Quackback;
  layout.compact = true;
  auth.user = null;
  onboardingReplay.active = false;
});

describe("WidgetIdentify", () => {
  it("hides the feedback launcher while a side panel covers its corner", () => {
    renderWithQuery(WidgetIdentify, {});
    expect(lastCommand()).toBe("showLauncher");

    const panel = render(SidePanel, {
      props: { onclose: () => {}, children: body },
    });
    flushSync();
    expect(lastCommand()).toBe("hideLauncher");

    panel.unmount();
    flushSync();
    expect(lastCommand()).toBe("showLauncher");
  });

  it("loads the SDK from the instance's own feedback board", () => {
    delete window.Quackback;
    // Kept out of the document: the test environment can't load it anyway.
    const append = vi
      .spyOn(document.head, "appendChild")
      .mockImplementation((node) => node);
    renderWithQuery(WidgetIdentify, {});

    const script = append.mock.calls[0]?.[0] as HTMLScriptElement;
    expect(script.src).toBe("https://feedback.example.com/api/widget/sdk.js");
    append.mockRestore();
  });

  it("stays away for an account that turned the launcher off", () => {
    auth.user = {
      id: "u1",
      onboardedAt: "2026-11-01T00:00:00.000Z",
      feedbackWidget: false,
    } as UserDto;
    renderWithQuery(WidgetIdentify, {});

    expect(quackback).not.toHaveBeenCalled();
  });

  it("hides the feedback launcher while the welcome tour covers the screen", () => {
    auth.user = { id: "u1", onboardedAt: null } as UserDto;
    renderWithQuery(WidgetIdentify, {});
    expect(lastCommand()).toBe("hideLauncher");

    auth.user = {
      id: "u1",
      onboardedAt: "2026-11-05T00:00:00.000Z",
    } as UserDto;
    flushSync();
    expect(lastCommand()).toBe("showLauncher");

    onboardingReplay.active = true;
    flushSync();
    expect(lastCommand()).toBe("hideLauncher");
  });

  it("hides the feedback launcher while a toast shares its corner", () => {
    renderWithQuery(WidgetIdentify, {});
    expect(lastCommand()).toBe("showLauncher");

    const id = toast.show("Saved");
    flushSync();
    expect(lastCommand()).toBe("hideLauncher");

    toast.dismiss(id);
    flushSync();
    expect(lastCommand()).toBe("showLauncher");
  });

  it("identifies the administrator of loomkeep.app to the feedback board", async () => {
    server.use(
      http.get(apiUrl("/users/me/widget-token"), () =>
        HttpResponse.json({ ssoToken: "signed" }),
      ),
    );
    instance.hosted = true;
    auth.user = { ...auth.user!, role: "ADMIN" };
    renderWithQuery(WidgetIdentify, {});

    await waitFor(() =>
      expect(quackback).toHaveBeenCalledWith("identify", {
        ssoToken: "signed",
      }),
    );
  });

  it.each([
    { role: "USER" as const, hosted: true },
    { role: "ADMIN" as const, hosted: false },
  ])(
    "leaves the widget anonymous ($role, hosted: $hosted)",
    async ({ role, hosted }) => {
      const asked = vi.fn();
      server.use(
        http.get(apiUrl("/users/me/widget-token"), () => {
          asked();
          return HttpResponse.json({ ssoToken: "signed" });
        }),
      );
      instance.hosted = hosted;
      auth.user = { ...auth.user!, role };
      renderWithQuery(WidgetIdentify, {});
      await new Promise((resolve) => setTimeout(resolve, 50));

      expect(asked).not.toHaveBeenCalled();
    },
  );

  it("forgets the identity on the board when signing out", () => {
    renderWithQuery(WidgetIdentify, {});

    auth.clear();

    expect(quackback).toHaveBeenCalledWith("logout");
  });
});
