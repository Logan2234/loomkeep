import { m } from "#lib/paraglide/messages.js";
import { renderWithQuery } from "#lib/test/render.js";
import { formatDate } from "#lib/ui/format.js";
import { toast } from "#lib/ui/toast-store.svelte.js";
import { screen } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import LoanRow from "./LoanRow.svelte";

const NONE = {
  lentOut: false,
  loanPerson: null,
  loanSince: null,
  loanActive: false,
};
const LENT = { ...NONE, lentOut: true, loanActive: true };

describe("LoanRow", () => {
  afterEach(() => {
    for (const item of [...toast.items]) toast.dismiss(item.id);
  });

  it("lends a copy, then asks to whom", async () => {
    const onChange = vi.fn();
    const user = userEvent.setup();
    const props = $state({ status: "PHYSICAL", loan: NONE, onChange });
    renderWithQuery(LoanRow, props);

    await user.click(screen.getByRole("button", { name: m.ownership_lend() }));
    expect(onChange).toHaveBeenCalledWith({ lentOut: true });

    props.loan = LENT;
    expect(await screen.findByText(m.ownership_loan_since())).toBeTruthy();
  });

  it("says who has it and since when, and takes it back in one press", async () => {
    const onChange = vi.fn();
    const user = userEvent.setup();
    renderWithQuery(LoanRow, {
      status: "PHYSICAL",
      loan: { ...LENT, loanPerson: "Alice", loanSince: "2020-12-06" },
      onChange,
    });

    const date = formatDate("2020-12-06", {
      day: "numeric",
      month: "short",
      year: "numeric",
    });
    expect(screen.getByText("Alice")).toBeTruthy();
    expect(screen.getByText(m.tracking_lent_on({ date }))).toBeTruthy();

    await user.click(
      screen.getByRole("button", { name: m.ownership_lent_returned() }),
    );
    expect(onChange).toHaveBeenCalledWith({ loanReturned: true });
    toast.selectAction(toast.items[0].id);
    expect(onChange).toHaveBeenLastCalledWith({ loanReturned: false });
  });

  it("leaves nothing to give back until a borrowing has its details", async () => {
    const user = userEvent.setup();
    renderWithQuery(LoanRow, {
      status: "BORROWED",
      loan: NONE,
      onChange: vi.fn(),
    });

    expect(
      screen.queryByRole("button", { name: m.ownership_borrowed_given_back() }),
    ).toBeNull();
    await user.click(
      screen.getByRole("button", { name: m.ownership_loan_add_details() }),
    );
    expect(screen.getByText(m.ownership_borrowed_from())).toBeTruthy();
  });

  it("has nothing to say about a digital copy", () => {
    renderWithQuery(LoanRow, {
      status: "DIGITAL",
      loan: NONE,
      onChange: vi.fn(),
    });
    expect(screen.queryByRole("button")).toBeNull();
  });
});
