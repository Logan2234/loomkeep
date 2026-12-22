import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { projector } from "./projector";

const REDUCED = "a11y-reduce-motion";

function move(wall: HTMLElement, pointerType: string) {
  const event = new MouseEvent("pointermove", { clientX: 50, clientY: 25 });
  wall.dispatchEvent(Object.assign(event, { pointerType }));
}

describe("projector", () => {
  let wall: HTMLElement;

  beforeEach(() => {
    document.documentElement.classList.remove(REDUCED);
    wall = document.createElement("div");
    wall.getBoundingClientRect = () => new DOMRect(0, 0, 200, 100);
  });

  afterEach(() => document.documentElement.classList.add(REDUCED));

  it("follows the mouse until detached", () => {
    const detach = projector(wall);
    move(wall, "mouse");
    expect(wall.style.getPropertyValue("--beam-x")).toBe("25%");
    expect(wall.style.getPropertyValue("--beam-y")).toBe("25%");

    detach();
    wall.removeAttribute("style");
    move(wall, "mouse");
    expect(wall.style.getPropertyValue("--beam-x")).toBe("");
  });

  it("stays still for a finger and under reduced motion", () => {
    projector(wall);
    move(wall, "touch");
    expect(wall.style.getPropertyValue("--beam-x")).toBe("");

    document.documentElement.classList.add(REDUCED);
    move(wall, "mouse");
    expect(wall.style.getPropertyValue("--beam-x")).toBe("");
  });
});
