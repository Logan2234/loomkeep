import type { StatsWorkDto } from "#lib/api/generated/contracts.js";
import { m } from "#lib/paraglide/messages.js";
import { applyUiVersion } from "#lib/shell/ui-version.js";
import { render, screen } from "@testing-library/svelte";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import StatsWorksModal from "./StatsWorksModal.svelte";

beforeEach(() => applyUiVersion(true));
afterEach(() => applyUiVersion(false));

const work = (title: string, rating: number | null): StatsWorkDto => ({
  domain: "BOOKS",
  title,
  imageUrl: null,
  rating,
  href: `/app/books/${title}`,
});

const show = (works: StatsWorkDto[]) =>
  render(StatsWorksModal, {
    props: { title: "1960s", works, loading: false, onclose: vi.fn() },
  });

it("counts the works and says how many ratings the average rests on", () => {
  show([work("Dune", 9), work("Solaris", 8), work("Ubik", null)]);

  expect(
    screen.getByText(
      `${m.stats_works_count_many({ count: 3 })}, ${m.stats_works_average_of({ average: "8.5", count: 2 })}`,
    ),
  ).toBeTruthy();
  expect(screen.getByRole("link", { name: /Dune/ })).toBeTruthy();
});

it("gives no average where every rating is the same", () => {
  show([work("Dune", 9), work("Solaris", 9)]);

  expect(screen.getByText(m.stats_works_count_many({ count: 2 }))).toBeTruthy();
});
