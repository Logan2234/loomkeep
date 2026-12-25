import { describe, expect, it } from "vitest";
import {
  blockAt,
  continueBlock,
  insertLink,
  insertSeparator,
  toggleBlock,
  toggleTask,
} from "./note-editing";

/** `|` marks the caret, or both ends of the selection. */
function read(marked: string) {
  const start = marked.indexOf("|");
  const end = marked.lastIndexOf("|");
  return {
    value: marked.replaceAll("|", ""),
    start,
    end: end === start ? start : end - 1,
  };
}

function show(edit: { value: string; start: number; end: number } | null) {
  if (!edit) return null;
  const { value, start, end } = edit;
  return start === end
    ? `${value.slice(0, start)}|${value.slice(start)}`
    : `${value.slice(0, start)}|${value.slice(start, end)}|${value.slice(end)}`;
}

describe("toggleBlock", () => {
  const toggle = (marked: string, block: Parameters<typeof toggleBlock>[3]) => {
    const { value, start, end } = read(marked);
    return show(toggleBlock(value, start, end, block));
  };

  it("makes the caret's line a heading, changes its level, and takes it off", () => {
    expect(toggle("a\nÉpi|sode 1\nb", "heading1")).toBe("a\n# Épi|sode 1\nb");
    expect(toggle("# Épi|sode 1", "heading3")).toBe("### Épi|sode 1");
    expect(toggle("### Épi|sode 1", "heading3")).toBe("Épi|sode 1");
  });

  it("numbers the selected lines, blank ones aside", () => {
    expect(toggle("|un\n\n- deux|", "ordered")).toBe("1. |un\n\n2. deux|");
  });

  it("starts a list on a blank line", () => {
    expect(toggle("|", "list")).toBe("- |");
  });

  it("never sends the caret above its line", () => {
    expect(toggle("a\n|> b", "quote")).toBe("a\n|b");
  });
});

describe("blockAt", () => {
  it("names the caret's line", () => {
    expect(blockAt("## Titre\ntexte", 4)).toBe("heading2");
    expect(blockAt("## Titre\ntexte", 9)).toBe(null);
    expect(blockAt("12. Titre", 9)).toBe("ordered");
  });
});

describe("insertSeparator", () => {
  const insert = (marked: string) => {
    const { value, start } = read(marked);
    return show(insertSeparator(value, start));
  };

  it("goes under the line, or in place of a blank one", () => {
    expect(insert("un| mot\nb")).toBe("un mot\n---\n|b");
    expect(insert("un\n|")).toBe("un\n---\n|");
    expect(insert("un\n|\nb")).toBe("un\n---\n|b");
  });
});

describe("continueBlock", () => {
  const enter = (marked: string) => {
    const { value, start } = read(marked);
    return show(continueBlock(value, start));
  };

  it("goes on with the list or the quote", () => {
    expect(enter("- un|")).toBe("- un\n- |");
    expect(enter("9. un|")).toBe("9. un\n10. |");
    expect(enter("> ci|té")).toBe("> ci\n> |té");
  });

  it("starts the next box unticked", () => {
    expect(enter("- [x] vu|")).toBe("- [x] vu\n- [ ] |");
    expect(enter("- [ ] |")).toBe("|");
  });

  it("leaves the list on an empty item", () => {
    expect(enter("- un\n- |")).toBe("- un\n|");
  });

  it("is a plain line break anywhere else", () => {
    expect(enter("texte|")).toBe(null);
    expect(enter("# Titre|")).toBe(null);
    expect(enter("|- un")).toBe(null);
    expect(enter("```\n- code|")).toBe(null);
  });
});

describe("toggleTask", () => {
  it("ticks and unticks the box of that line only", () => {
    const note = "- [ ] a\n- [ ] b";
    expect(toggleTask(note, 1)).toBe("- [ ] a\n- [x] b");
    expect(toggleTask(toggleTask(note, 1), 1)).toBe(note);
  });
});

describe("insertLink", () => {
  const link = (marked: string) => {
    const { value, start, end } = read(marked);
    return show(insertLink(value, start, end));
  };

  it("asks for what the selection doesn't give", () => {
    expect(link("voir |Dune|")).toBe("voir [Dune](https://|)");
    expect(link("|https://x.org|")).toBe("[|](https://x.org)");
    expect(link("|")).toBe("[|](https://)");
  });
});
