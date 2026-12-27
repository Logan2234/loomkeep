import { m } from "#lib/paraglide/messages.js";
import { render, screen } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { expect, it } from "vitest";
import { centered, MAX_ZOOM } from "./crop";
import PhotoCropper from "./PhotoCropper.svelte";

const photo = { width: 800, height: 800 } as ImageBitmap;

it("zooms with its two buttons, up to each end", async () => {
  const user = userEvent.setup();
  render(PhotoCropper, { photo, framing: centered(photo) });
  const zoom = () =>
    screen.getByRole<HTMLInputElement>("slider", {
      name: m.profile_photo_zoom(),
    }).valueAsNumber;
  const button = (name: string) =>
    screen.getByRole<HTMLButtonElement>("button", { name });

  expect(button(m.profile_photo_zoom_out()).disabled).toBe(true);
  await user.click(button(m.profile_photo_zoom_in()));
  expect(zoom()).toBe(1.25);
  await user.click(button(m.profile_photo_zoom_out()));
  expect(zoom()).toBe(1);

  while (!button(m.profile_photo_zoom_in()).disabled)
    await user.click(button(m.profile_photo_zoom_in()));
  expect(zoom()).toBe(MAX_ZOOM);
});
