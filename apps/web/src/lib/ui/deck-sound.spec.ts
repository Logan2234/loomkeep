import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { deckSoundOn, playStamp, setDeckSound } from "./deck-sound";

describe("deck sound", () => {
  let store: Map<string, string>;
  const AudioContext = vi.fn();

  beforeEach(() => {
    store = new Map();
    vi.stubGlobal("localStorage", {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => store.set(key, value),
    });
    vi.stubGlobal("AudioContext", AudioContext);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    AudioContext.mockClear();
  });

  it("stays silent until the user turns it on", () => {
    expect(deckSoundOn()).toBe(false);
    playStamp();
    expect(AudioContext).not.toHaveBeenCalled();
  });

  it("remembers the choice on the device", () => {
    setDeckSound(true);
    expect(deckSoundOn()).toBe(true);
    setDeckSound(false);
    expect(deckSoundOn()).toBe(false);
  });
});
