import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { doubletap } from "./doubletap";

function tap(target: Element, at: number, pointerType = "touch") {
  for (const [type, time] of [
    ["pointerdown", at],
    ["pointerup", at + 50],
  ] as const) {
    const event = new PointerEvent(type, {
      bubbles: true,
      pointerType,
      clientX: 40,
      clientY: 40,
    });
    Object.defineProperty(event, "timeStamp", { value: time });
    target.dispatchEvent(event);
  }
}

describe("doubletap", () => {
  let node: HTMLElement;

  beforeEach(() => {
    node = document.createElement("div");
    document.body.append(node);
  });

  afterEach(() => node.remove());

  it("fires on two quick taps, not on two slow ones", () => {
    const onDoubleTap = vi.fn();
    doubletap(node, { onDoubleTap });

    tap(node, 0);
    tap(node, 1000);
    expect(onDoubleTap).not.toHaveBeenCalled();

    tap(node, 1150);
    expect(onDoubleTap).toHaveBeenCalledOnce();
  });

  it("leaves a link its taps, and ignores a mouse", () => {
    const onDoubleTap = vi.fn();
    const link = node.appendChild(document.createElement("a"));
    doubletap(node, { onDoubleTap });

    tap(link, 0);
    tap(link, 150);
    tap(node, 1000, "mouse");
    tap(node, 1150, "mouse");

    expect(onDoubleTap).not.toHaveBeenCalled();
  });
});
