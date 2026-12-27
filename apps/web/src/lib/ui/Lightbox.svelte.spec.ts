import { m } from "#lib/paraglide/messages.js";
import { render, screen } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { expect, it, vi } from "vitest";
import Lightbox from "./Lightbox.svelte";

it("goes straight to the image whose thumbnail is pressed", async () => {
  render(Lightbox, {
    props: {
      images: ["a", "b", "c"].map((name) => ({
        src: `https://img.example/${name}.jpg`,
        alt: name,
      })),
      onClose: vi.fn(),
    },
  });
  expect(
    screen.getByText(m.common_image_position({ index: 1, total: 3 })),
  ).toBeTruthy();

  await userEvent.click(
    screen.getByRole("button", { name: m.common_image_number({ index: 3 }) }),
  );

  expect(
    screen.getByText(m.common_image_position({ index: 3, total: 3 })),
  ).toBeTruthy();
  expect(
    screen
      .getByRole("link", { name: m.common_image_open() })
      .getAttribute("href"),
  ).toBe("https://img.example/c.jpg");
});
