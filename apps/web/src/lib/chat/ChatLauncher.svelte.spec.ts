import type { UserDto } from "#lib/api/generated/contracts.js";
import { auth } from "#lib/auth/auth.svelte.js";
import { chat } from "#lib/chat/chat.svelte.js";
import { m } from "#lib/paraglide/messages.js";
import { chatBubble } from "#lib/shell/corner-launchers.svelte.js";
import { layout } from "#lib/shell/layout.svelte.js";
import { applyUiVersion } from "#lib/shell/ui-version.js";
import { visit } from "#lib/test/navigation.svelte.js";
import { renderWithQuery } from "#lib/test/render.js";
import { fireEvent, screen, waitFor } from "@testing-library/svelte";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import ChatLauncher from "./ChatLauncher.svelte";

vi.mock("$app/state", () => import("#lib/test/navigation.svelte.js"));
vi.mock("$app/navigation", () => import("#lib/test/navigation.svelte.js"));
vi.mock(
  "./ChatPanel.svelte",
  () => import("#lib/test/ReviewSectionStub.svelte"),
);

const bubble = () => screen.queryByRole("button", { name: m.chat_title() });

beforeEach(() => {
  visit("/app");
  layout.compact = false;
  auth.user = { onboardedAt: "2026-01-01T00:00:00.000Z" } as UserDto;
});

afterEach(() => {
  chat.close();
  chatBubble.setHidden(false);
  applyUiVersion(false);
  layout.compact = true;
});

it("hides the bubble when the V2's setting says so", () => {
  applyUiVersion(true);
  chatBubble.setHidden(true);
  renderWithQuery(ChatLauncher, {});

  expect(bubble()).toBeNull();
});

it("brings a hidden bubble back to close a panel opened from elsewhere", async () => {
  applyUiVersion(true);
  chatBubble.setHidden(true);
  renderWithQuery(ChatLauncher, {});
  chat.show();

  await fireEvent.click(
    await screen.findByRole("button", { name: m.chat_close() }),
  );

  expect(chat.open).toBe(false);
  await waitFor(() => expect(screen.queryByRole("button")).toBeNull());
});

it("keeps the bubble in the V1, whose menu has no Messages", () => {
  chatBubble.setHidden(true);
  renderWithQuery(ChatLauncher, {});

  expect(bubble()).toBeTruthy();
});
