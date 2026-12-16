import { renderWithQuery } from "#lib/test/render.js";
import { screen, waitFor } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { createRawSnippet } from "svelte";
import { describe, expect, it, vi } from "vitest";
import SwipeDeck, { type SwipeAction } from "./SwipeDeck.svelte";

const ACTIONS: SwipeAction[] = [
  {
    id: "keep",
    direction: "right",
    label: "Keep",
    stamp: "Keep",
    icon: "check",
    tone: "success",
    holdLabel: "hold to pin",
  },
  {
    id: "later",
    direction: "up",
    label: "Later",
    stamp: "Later",
    icon: "hourglass",
    tone: "accent",
  },
  {
    id: "drop",
    direction: "left",
    label: "Drop",
    stamp: "Drop",
    icon: "x",
    tone: "dim",
  },
];

function renderDeck({ withBack = false, foil = false } = {}) {
  const ondecide = vi.fn();
  const onundo = vi.fn();
  renderWithQuery(SwipeDeck<string>, {
    items: ["Dune", "Alien"],
    key: (item: string) => item,
    actions: ACTIONS,
    label: "Sort",
    undoLabel: "Undo",
    card: createRawSnippet((item: () => string) => ({
      render: () => `<p>${item()}</p>`,
    })),
    done: createRawSnippet(() => ({ render: () => "<p>All sorted</p>" })),
    ...(withBack
      ? {
          back: createRawSnippet((item: () => string) => ({
            render: () => `<p>About ${item()}</p>`,
          })),
        }
      : {}),
    foil,
    ondecide,
    onundo,
  });
  return { ondecide, onundo };
}

describe("SwipeDeck", () => {
  it("answers from the arrows, Shift holding, Backspace taking back", async () => {
    const { ondecide, onundo } = renderDeck();
    expect(document.activeElement).toBe(
      screen.getByRole("group", { name: "Sort" }),
    );

    await userEvent.keyboard("{Shift>}{ArrowRight}{/Shift}");
    await waitFor(() =>
      expect(ondecide).toHaveBeenCalledWith(
        "Dune",
        "keep",
        true,
        expect.anything(),
      ),
    );

    await userEvent.keyboard("{ArrowUp}");
    await waitFor(() =>
      expect(ondecide).toHaveBeenLastCalledWith(
        "Alien",
        "later",
        false,
        expect.anything(),
      ),
    );
    expect(await screen.findByText("All sorted")).toBeTruthy();

    await userEvent.keyboard("{Backspace}");
    await waitFor(() => expect(onundo).toHaveBeenCalledWith("Alien", "later"));
    expect(await screen.findByText("Alien")).toBeTruthy();
  });

  it("keeps the arrows from reaching a handler around it", async () => {
    const outside = vi.fn();
    window.addEventListener("keydown", outside);
    renderDeck();

    await userEvent.keyboard("{ArrowLeft}");

    expect(outside.mock.calls.some(([e]) => !e.defaultPrevented)).toBe(false);
    window.removeEventListener("keydown", outside);
  });

  it("turns the card over on Space, and back on the next card", async () => {
    const { ondecide } = renderDeck({ withBack: true });
    expect(screen.queryByText("About Dune")).toBeNull();

    await userEvent.keyboard(" ");
    expect(await screen.findByText("About Dune")).toBeTruthy();

    await userEvent.keyboard("{ArrowLeft}");
    await waitFor(() => expect(ondecide).toHaveBeenCalled());
    await waitFor(() => expect(screen.queryByText(/^About/)).toBeNull());
  });

  // A blend inside the face (the glare under the mouse, a card's own sheen)
  // isolates the nearest stacking context: were it the turning card, its 3D
  // would flatten and show the front mirrored instead of the back.
  it("keeps the front face's blends from flattening the turned card", async () => {
    renderDeck({ withBack: true });

    await userEvent.keyboard(" ");
    await screen.findByText("About Dune");

    const front = screen.getAllByText("Dune")[0].closest(".backface-hidden");
    expect(front?.classList.contains("isolate")).toBe(true);
  });

  it("keeps every answer of a quick tapper, the last throw cut short", async () => {
    const { ondecide } = renderDeck();

    await userEvent.keyboard("{ArrowLeft}{ArrowUp}");

    expect(ondecide.mock.calls.map(([item, action]) => [item, action])).toEqual(
      [
        ["Dune", "drop"],
        ["Alien", "later"],
      ],
    );
  });

  it("leans a foil card with the phone", async () => {
    document.documentElement.classList.remove("a11y-reduce-motion");
    vi.stubGlobal("matchMedia", (query: string) => ({
      matches: query.includes("coarse"),
      addEventListener: () => {},
      removeEventListener: () => {},
    }));

    try {
      renderDeck({ foil: true });
      const lean = (beta: number, gamma: number) =>
        window.dispatchEvent(
          Object.assign(new Event("deviceorientation"), { beta, gamma }),
        );

      lean(40, 0);
      lean(52.5, -12.5);

      const top = document.querySelector("[data-top] > div") as HTMLElement;
      await waitFor(() =>
        expect(top.style.transform).toBe("rotateY(-3.5deg) rotateX(-3.5deg)"),
      );
    } finally {
      vi.unstubAllGlobals();
      document.documentElement.classList.add("a11y-reduce-motion");
    }
  });
});
