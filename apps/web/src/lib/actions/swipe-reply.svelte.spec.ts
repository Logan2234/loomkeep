import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { swipeReply } from "./swipe-reply";

vi.mock("#lib/native/haptics.js", () => ({ tapFeedback: vi.fn() }));

function pointer(node: HTMLElement, type: string, x: number, y = 100) {
  node.dispatchEvent(
    new PointerEvent(type, {
      bubbles: true,
      pointerType: "touch",
      pointerId: 1,
      clientX: x,
      clientY: y,
    }),
  );
}

function drag(node: HTMLElement, from: number, to: number) {
  pointer(node, "pointerdown", from);
  pointer(node, "pointermove", to);
  pointer(node, "pointerup", to);
}

describe("swipeReply", () => {
  let node: HTMLElement;

  beforeEach(() => {
    node = document.createElement("div");
    document.body.append(node);
  });

  afterEach(() => node.remove());

  it("answers once dragged far enough its own way", () => {
    const onReply = vi.fn();
    swipeReply(node, { direction: 1, onReply });

    drag(node, 100, 180);

    expect(onReply).toHaveBeenCalledOnce();
    expect(node.style.transform).toBe("");
  });

  it("travels leftwards for the viewer's own message", () => {
    const onReply = vi.fn();
    swipeReply(node, { direction: -1, onReply });

    drag(node, 200, 280);
    expect(onReply).not.toHaveBeenCalled();

    drag(node, 200, 120);
    expect(onReply).toHaveBeenCalledOnce();
  });

  it("does nothing on a short drag", () => {
    const onReply = vi.fn();
    swipeReply(node, { direction: 1, onReply });

    drag(node, 100, 130);

    expect(onReply).not.toHaveBeenCalled();
  });

  it("leaves the screen's edge to the back gesture", () => {
    const onReply = vi.fn();
    swipeReply(node, { direction: 1, onReply });

    drag(node, 10, 100);

    expect(onReply).not.toHaveBeenCalled();
  });

  it("lets a vertical drag scroll", () => {
    const onReply = vi.fn();
    swipeReply(node, { direction: 1, onReply });

    pointer(node, "pointerdown", 100);
    pointer(node, "pointermove", 105, 160);
    pointer(node, "pointermove", 190, 170);
    pointer(node, "pointerup", 190, 170);

    expect(onReply).not.toHaveBeenCalled();
  });
});
