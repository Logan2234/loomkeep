import type { UserDto } from "#lib/api/generated/contracts.js";
import { auth } from "#lib/auth/auth.svelte.js";
import { apiUrl, server } from "#lib/test/msw.js";
import { renderWithQuery } from "#lib/test/render.js";
import { screen, waitFor } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { afterEach, expect, it, vi } from "vitest";
import ContentSettings from "./+page.svelte";

vi.mock("$app/state", () => import("#lib/test/navigation.svelte.js"));
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  auth.user = null;
});

it("allows today's local birth date just after midnight", async () => {
  vi.stubEnv("TZ", "Europe/Paris");
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(2026, 9, 4, 0, 30));
  auth.user = { birthDate: null, spoilerSensitivity: "AUTO" } as UserDto;
  const sent = vi.fn();
  server.use(
    http.patch(apiUrl("/users/me"), async ({ request }) => {
      sent(await request.json());
      return HttpResponse.json(auth.user);
    }),
  );
  renderWithQuery(ContentSettings, {});

  // English puts the month first.
  const boxes = screen.getAllByRole("textbox");
  for (const [i, part] of ["10", "04", "2026"].entries())
    await userEvent.type(boxes[i], part);

  await waitFor(() =>
    expect(sent).toHaveBeenCalledWith({ birthDate: "2026-10-04" }),
  );
});
