import { m } from "#lib/paraglide/messages.js";
import { renderWithQuery } from "#lib/test/render.js";
import type { TrendPeriod } from "@loomkeep/shared/contracts";
import { screen, waitFor } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { createRawSnippet } from "svelte";
import { expect, it } from "vitest";
import TrendPeriodCard from "./TrendPeriodCard.svelte";

type Trend = ReturnType<typeof trend>;

const trend = (period: TrendPeriod, total: number) => ({
  period,
  points: [],
  total,
});

it("keeps the curve on screen while another period loads", async () => {
  const answers: ((value: Trend) => void)[] = [];
  renderWithQuery(TrendPeriodCard<Trend>, {
    title: "New accounts",
    initial: trend("week", 7),
    load: () => new Promise((resolve) => answers.push(resolve)),
    footer: createRawSnippet<[Trend]>((shown) => ({
      render: () => `<p data-testid="total">${shown().total}</p>`,
      setup: (node) => {
        $effect(() => {
          node.textContent = String(shown().total);
        });
      },
    })),
  });
  const user = userEvent.setup();
  const total = () => screen.getByTestId("total").textContent;
  const pick = (label: string) =>
    user.click(screen.getByRole("button", { name: label }));

  await pick(m.common_month());
  answers[0](trend("month", 30));
  await waitFor(() => expect(total()).toBe("30"));

  await pick(m.common_year());
  expect(total()).toBe("30");
  expect(
    screen
      .getByRole("button", { name: m.common_year() })
      .getAttribute("aria-pressed"),
  ).toBe("true");

  answers[1](trend("year", 365));
  await waitFor(() => expect(total()).toBe("365"));
});
