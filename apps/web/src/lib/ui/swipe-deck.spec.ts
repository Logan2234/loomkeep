import { describe, expect, it } from "vitest";
import {
  heading,
  headingStrength,
  isTap,
  keyDirection,
  leanTilt,
  thrownTo,
} from "./swipe-deck";

describe("thrownTo", () => {
  it("throws a card far enough to a side or up", () => {
    expect(thrownTo(120, 10)).toBe("right");
    expect(thrownTo(-120, 10)).toBe("left");
    expect(thrownTo(20, -100)).toBe("up");
  });

  it("lets a short drag fall back into place", () => {
    expect(thrownTo(60, -40)).toBeNull();
    expect(thrownTo(0, 140)).toBeNull();
  });

  it("goes sideways when the drift outweighs the rise", () => {
    expect(thrownTo(150, -100)).toBe("right");
  });
});

describe("heading", () => {
  it("shows where a drag is going, and how surely", () => {
    expect(heading(30, -5)).toBe("right");
    expect(heading(5, -40)).toBe("up");
    expect(heading(0, 40)).toBeNull();
    expect(headingStrength(50, 0)).toBe(0.5);
    expect(headingStrength(0, -180)).toBe(1);
  });
});

describe("keyDirection", () => {
  it("maps the arrows to a throw", () => {
    expect(keyDirection("ArrowUp")).toBe("up");
    expect(keyDirection("ArrowDown")).toBeNull();
  });
});

describe("isTap", () => {
  it("tells a tap from the start of a drag", () => {
    expect(isTap(2, 3)).toBe(true);
    expect(isTap(8, 0)).toBe(false);
  });
});

describe("leanTilt", () => {
  const rest = { beta: 40, gamma: 0 };

  it("centres the sheen as the phone was first held", () => {
    expect(leanTilt(40, 0, rest)).toEqual({ x: 0.5, y: 0.5 });
  });

  it("follows the lean, up to a full tilt", () => {
    expect(leanTilt(52.5, -12.5, rest)).toEqual({ x: 0.25, y: 0.75 });
    expect(leanTilt(90, 60, rest)).toEqual({ x: 1, y: 1 });
  });
});
