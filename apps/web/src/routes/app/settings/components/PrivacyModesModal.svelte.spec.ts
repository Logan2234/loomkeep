import { m } from "#lib/paraglide/messages.js";
import { renderWithQuery } from "#lib/test/render.js";
import { screen, within } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { expect, it, vi } from "vitest";
import PrivacyModesModal from "./PrivacyModesModal.svelte";

const line = (action: string) =>
  within(screen.getByText(action).closest("li")!);

it("opens on the current mode, then shows what another one allows", async () => {
  renderWithQuery(PrivacyModesModal, { current: "PRIVATE", onclose: vi.fn() });

  const followed = () => line(m.settings_privacy_rule_followed());
  expect(followed().getByText(m.settings_privacy_on_request())).toBeTruthy();

  await userEvent.click(
    screen.getByRole("button", { name: m.profile_ghost() }),
  );

  expect(followed().getByText(m.common_no())).toBeTruthy();
  expect(
    line(m.settings_privacy_rule_comment()).getByText(
      m.settings_privacy_rule_anonymously(),
    ),
  ).toBeTruthy();
});
