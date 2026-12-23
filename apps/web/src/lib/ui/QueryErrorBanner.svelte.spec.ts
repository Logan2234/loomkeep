import { m } from "#lib/paraglide/messages.js";
import { renderWithQuery } from "#lib/test/render.js";
import { screen, waitFor } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { expect, it, vi } from "vitest";
import QueryErrorBanner from "./QueryErrorBanner.svelte";

it("retries through the caller, its button off until the answer", async () => {
  let answer = () => {};

  const onRetry = vi.fn(
    () => new Promise<void>((resolve) => (answer = resolve)),
  );
  renderWithQuery(QueryErrorBanner, { message: "Unreachable", onRetry });

  screen.getByText("Unreachable");
  const button = screen.getByRole<HTMLButtonElement>("button", {
    name: m.common_retry(),
  });
  await userEvent.click(button);

  expect(onRetry).toHaveBeenCalledOnce();
  expect(button.disabled).toBe(true);
  answer();
  await waitFor(() => expect(button.disabled).toBe(false));
});
