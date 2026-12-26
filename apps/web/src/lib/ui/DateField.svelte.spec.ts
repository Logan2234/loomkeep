import type { UserDto } from "#lib/api/generated/contracts.js";
import { auth } from "#lib/auth/auth.svelte.js";
import { m } from "#lib/paraglide/messages.js";
import { layout } from "#lib/shell/layout.svelte.js";
import { applyUiVersion } from "#lib/shell/ui-version.js";
import { render, screen, within } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import BirthDateField from "./BirthDateField.svelte";
import DateField from "./DateField.svelte";
import DateRangeField from "./DateRangeField.svelte";
import DateTimeField from "./DateTimeField.svelte";
import { DATE_LONG_OPTIONS, formatDate } from "./format";

const day = (iso: string) =>
  screen.getByRole("button", { name: formatDate(iso, DATE_LONG_OPTIONS) });

beforeEach(() => {
  auth.user = { locale: "fr" } as UserDto;
  applyUiVersion(true);
  layout.compact = false;
  vi.useFakeTimers({ toFake: ["Date"], now: new Date(2026, 11, 26, 12) });
});

afterEach(() => {
  vi.useRealTimers();
  applyUiVersion(false);
  layout.compact = true;
  auth.user = null;
});

describe("a day", () => {
  const show = (props = {}) => {
    const onchange = vi.fn();
    render(DateField, {
      label: "Date",
      value: "2026-12-26",
      max: "2026-12-26",
      onchange,
      ...props,
    });
    return onchange;
  };

  it("is typed, its slashes put in, and never past its limit", async () => {
    const onchange = show();
    const user = userEvent.setup();
    const field = screen.getByRole<HTMLInputElement>("textbox", {
      name: "Date",
    });

    await user.clear(field);
    await user.type(field, "24122026");
    expect(field.value).toBe("24/12/2026");
    expect(onchange).toHaveBeenLastCalledWith("2026-12-24");

    await user.clear(field);
    await user.type(field, "31122026");
    await user.tab();
    expect(field.value).toBe("24/12/2026");
    expect(onchange).toHaveBeenCalledTimes(1);
  });

  it("is picked in another year through its title", async () => {
    const onchange = show();
    const user = userEvent.setup();

    await user.click(
      screen.getByRole("button", { name: m.common_date_open_calendar() }),
    );
    expect(day("2026-12-27")).toHaveProperty("disabled", true);
    await user.click(screen.getByRole("button", { expanded: false }));
    await user.click(screen.getByRole("button", { name: "2019" }));
    await user.click(
      screen.getByRole("button", {
        name: formatDate("2019-05-01", { month: "long" }),
      }),
    );
    await user.click(day("2019-05-12"));

    expect(onchange).toHaveBeenCalledExactlyOnceWith("2019-05-12");
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("moves by the arrow keys, from one month to the next", async () => {
    show({ value: "2026-12-01" });
    const user = userEvent.setup();

    await user.click(
      screen.getByRole("button", { name: m.common_date_open_calendar() }),
    );
    day("2026-12-01").focus();
    await user.keyboard("{ArrowLeft}");
    expect(document.activeElement).toBe(day("2026-11-30"));
    await user.keyboard("{PageDown}");
    expect(document.activeElement).toBe(day("2026-12-26"));
  });

  it("keeps the phone's wheel, and the V1's field", () => {
    layout.compact = true;
    show();
    expect(screen.getByLabelText("Date").getAttribute("type")).toBe("date");
  });
});

describe("a date of birth", () => {
  const boxes = () => screen.getAllByRole<HTMLInputElement>("textbox");

  it("moves on once a box is full, and back when erasing an empty one", async () => {
    const onchange = vi.fn();
    render(BirthDateField, { label: "Birth", max: "2026-12-26", onchange });
    const user = userEvent.setup();
    const [first, second, third] = boxes();

    await user.type(first, "12");
    expect(document.activeElement).toBe(second);
    await user.keyboard("{Backspace}");
    expect(document.activeElement).toBe(first);
    expect(first.value).toBe("12");

    await user.keyboard("{Backspace}{Backspace}7");
    expect(first.value).toBe("07");
    await user.keyboard("05");
    expect(document.activeElement).toBe(third);
    expect(onchange).not.toHaveBeenCalled();
    await user.keyboard("1990");
    expect(onchange).toHaveBeenCalledExactlyOnceWith("1990-05-07");
  });

  it("takes a whole date pasted in it, and saves none that doesn't exist", async () => {
    const onchange = vi.fn();
    render(BirthDateField, { label: "Birth", max: "2026-12-26", onchange });
    const user = userEvent.setup();

    await user.click(boxes()[0]);
    await user.paste("31/02/1990");
    expect(boxes().map(({ value }) => value)).toEqual(["31", "02", "1990"]);
    expect(boxes()[0].getAttribute("aria-invalid")).toBe("true");
    expect(onchange).not.toHaveBeenCalled();
  });
});

it("picks a period in two clicks, whichever end comes first", async () => {
  const onchange = vi.fn();
  render(DateRangeField, { from: "", to: "", emptyLabel: "All", onchange });
  const user = userEvent.setup();

  await user.click(screen.getByRole("button", { name: "All" }));
  await user.click(day("2026-12-16"));
  expect(onchange).not.toHaveBeenCalled();
  await user.click(day("2026-12-08"));
  expect(onchange).toHaveBeenCalledExactlyOnceWith("2026-12-08", "2026-12-16");
});

it("picks a day and its hour", async () => {
  render(DateTimeField, { label: "Start", value: "2026-12-28T09:00" });
  const user = userEvent.setup();

  await user.click(screen.getByRole("button", { name: /^Start/ }));
  await user.click(day("2026-12-30"));
  const dialog = within(screen.getByRole("dialog"));
  await user.clear(dialog.getAllByRole("textbox")[0]);
  await user.type(dialog.getAllByRole("textbox")[0], "14");
  await user.click(dialog.getByRole("button", { name: m.common_ok() }));

  expect(screen.getByRole("button", { name: /^Start/ }).textContent).toContain(
    "30/12/2026 14:00",
  );
});
