/** What a line of a private note can be, as its toolbar offers it. */
export type NoteBlock =
  "heading1" | "heading2" | "heading3" | "list" | "task" | "ordered" | "quote";

/** A note's new text, with where its selection goes. */
export interface NoteEdit {
  value: string;
  start: number;
  end: number;
}

const PREFIX = /^(?:#{1,3} +|[-*] \[[ xX]\] |[-*] |\d{1,3}\. |> ?)/;

const prefixOf = (line: string) => PREFIX.exec(line)?.[0] ?? "";

function blockOf(prefix: string): NoteBlock | null {
  if (prefix === "") return null;
  if (prefix.startsWith("#"))
    return `heading${prefix.trimEnd().length as 1 | 2 | 3}`;
  if (prefix.startsWith(">")) return "quote";
  if (/^\d/.test(prefix)) return "ordered";
  return prefix.includes("[") ? "task" : "list";
}

function prefixFor(block: NoteBlock, position: number): string {
  switch (block) {
    case "heading1":
      return "# ";
    case "heading2":
      return "## ";
    case "heading3":
      return "### ";
    case "list":
      return "- ";
    case "task":
      return "- [ ] ";
    case "ordered":
      return `${position}. `;
    case "quote":
      return "> ";
  }
}

const lineStart = (value: string, at: number) =>
  value.lastIndexOf("\n", at - 1) + 1;

function lineEnd(value: string, at: number): number {
  const end = value.indexOf("\n", at);
  return end === -1 ? value.length : end;
}

/** What the caret's line is, for the toolbar's pressed button. */
export function blockAt(value: string, at: number): NoteBlock | null {
  return blockOf(
    prefixOf(value.slice(lineStart(value, at), lineEnd(value, at))),
  );
}

/**
 * Turns the selected lines into the block, or back into plain text when they
 * all are one already. Blank lines are left alone, unless there is only one.
 */
export function toggleBlock(
  value: string,
  start: number,
  end: number,
  block: NoteBlock,
): NoteEdit {
  const from = lineStart(value, start);
  const to = lineEnd(value, end);
  const lines = value.slice(from, to).split("\n");
  const concerned = (line: string) => lines.length === 1 || line.trim() !== "";
  const remove = lines
    .filter(concerned)
    .every((line) => blockOf(prefixOf(line)) === block);
  let position = 0;

  const next = lines.map((line) => {
    if (!concerned(line)) return line;
    const text = line.slice(prefixOf(line).length);
    return remove ? text : prefixFor(block, ++position) + text;
  });
  const text = next.join("\n");
  const firstShift = next[0].length - lines[0].length;

  return {
    value: value.slice(0, from) + text + value.slice(to),
    start: Math.max(from, start + firstShift),
    end: Math.max(from, end + text.length - (to - from)),
  };
}

/** A separator under the caret's line, or in place of a blank one. */
export function insertSeparator(value: string, at: number): NoteEdit {
  const end = lineEnd(value, at);
  const blank = value.slice(lineStart(value, at), end).trim() === "";
  const before = value.slice(0, blank ? lineStart(value, at) : end);
  const inserted = blank ? "---\n" : "\n---\n";
  const caret = before.length + inserted.length;
  // The line break that followed is the one just inserted.
  const after = value.slice(end).replace(/^\n/, "");
  return { value: before + inserted + after, start: caret, end: caret };
}

/**
 * Enter inside a list or a quote starts its next line; on an empty item it
 * leaves the list. Null when Enter is just a line break.
 */
export function continueBlock(value: string, at: number): NoteEdit | null {
  const from = lineStart(value, at);
  const line = value.slice(from, lineEnd(value, at));
  const prefix = prefixOf(line);
  const block = blockOf(prefix);

  if (!block || block.startsWith("heading") || at < from + prefix.length) {
    return null;
  }

  const fences = value.slice(0, from).match(/^```/gm)?.length ?? 0;
  if (fences % 2 === 1) return null;

  if (line.slice(prefix.length).trim() === "") {
    return {
      value: value.slice(0, from) + value.slice(from + line.length),
      start: from,
      end: from,
    };
  }

  const next =
    block === "ordered"
      ? `${Number.parseInt(prefix) + 1}. `
      : block === "task"
        ? prefixFor("task", 1)
        : prefix;
  const caret = at + 1 + next.length;
  return {
    value: `${value.slice(0, at)}\n${next}${value.slice(at)}`,
    start: caret,
    end: caret,
  };
}

/** Ticks or unticks the box written on that line. */
export function toggleTask(value: string, line: number): string {
  const lines = value.split("\n");
  lines[line] = lines[line].replace(
    /^([-*] \[)([ xX])/,
    (_, open: string, box: string) => open + (box === " " ? "x" : " "),
  );
  return lines.join("\n");
}

const ADDRESS = "https://";

/**
 * Names a link after the selection, the address left to type; a selected
 * address is kept, its name left to type.
 */
export function insertLink(
  value: string,
  start: number,
  end: number,
): NoteEdit {
  const selected = value.slice(start, end);
  const isAddress = /^https?:\/\/\S+$/.test(selected);
  const label = isAddress ? "" : selected;
  const link = `[${label}](${isAddress ? selected : ADDRESS})`;
  const caret = start + (isAddress || label === "" ? 1 : link.length - 1);
  return {
    value: value.slice(0, start) + link + value.slice(end),
    start: caret,
    end: caret,
  };
}
