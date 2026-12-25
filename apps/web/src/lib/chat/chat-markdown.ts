import { episodeCode, MESSAGE_LINK, profilePath } from "@loomkeep/shared/rules";

/**
 * The restricted markdown a message — or a work's comment — is written in:
 * **bold**, *italic*, ***both***, ~~strike~~, `code`, ||spoiler||, bare
 * links, #[Title](/app/…) work mentions, @[Name](/app/u/…) people (a
 * comment's mentions, turned into tokens for display by `withUserTokens`)
 * and episode codes (S02E05); and, line by line, `> ` quotes,
 * `- ` lists and ``` code blocks. Parsed into nodes the component renders
 * itself, never into HTML: a message is someone else's text, so nothing in
 * it may become markup.
 *
 * A private note (`note`) also has `#`, `##` and `###` headings, `---`
 * separators, `1. ` and `- [ ] ` lists, which would be out of scale in a
 * bubble, and `[label](https://…)` links.
 */
export type ChatNode =
  | { type: "text"; text: string }
  | { type: "code"; text: string }
  | { type: "link"; href: string; label?: string }
  | { type: "mention"; title: string; href: string }
  | { type: "user"; label: string; href: string }
  | { type: "episode"; season: number; episode: number; code: string }
  | {
      type: "strong" | "em" | "strike" | "spoiler" | "quote";
      children: ChatNode[];
    }
  | { type: "list"; items: ChatNode[][] }
  | { type: "ordered"; items: { number: number; children: ChatNode[] }[] }
  | { type: "tasks"; items: ChatTask[] }
  | { type: "heading"; level: 1 | 2 | 3; children: ChatNode[] }
  | { type: "separator" }
  | { type: "codeblock"; text: string };

/** A box to tick, with the line of the text it is written on. */
interface ChatTask {
  checked: boolean;
  line: number;
  children: ChatNode[];
}

interface MarkdownOptions {
  /** A private note, not a message or a comment. */
  note?: boolean;
}

type Wrapper = "strong" | "em" | "strike" | "spoiler";

// Longest markers first, so `**` is never read as two `*`.
const MARKERS: [string, Wrapper[]][] = [
  ["||", ["spoiler"]],
  ["***", ["strong", "em"]],
  ["**", ["strong"]],
  ["~~", ["strike"]],
  ["*", ["em"]],
];

const LINK = new RegExp(MESSAGE_LINK.source, "y");
/** A work page's path, the only target a mention may point at. */
const WORK_PATH =
  "\\/app\\/(?:media\\/(?:movie|series|anime)|games|books|music|podcasts)\\/[^\\s()]+";
/** A stored mention, `#[Title](/app/games/1942)`: its title, then its path. */
export const MENTION_PATTERN = `#\\[([^\\]\\n]{1,120})\\]\\((${WORK_PATH})\\)`;
const MENTION = new RegExp(MENTION_PATTERN, "y");
const USER = /@\[([^\]\n]{1,60})\]\((\/app\/u\/[\w.-]+)\)/y;
const EPISODE = /S(\d{1,2}) ?E(\d{1,3})/iy;
const WORD = /[\p{L}\p{N}]/u;
const HEADING = /^(#{1,3}) +(?=\S)/;
const SEPARATOR = /^-{3,}\s*$/;
const ORDERED = /^(\d{1,3})\. /;
const TASK = /^[-*] \[([ xX])\] /;
// An address may hold one pair of brackets, as Wikipedia's do.
const NAMED_LINK =
  /\[([^\]\n]{1,200})\]\((https?:\/\/[^\s()<>]+(?:\([^\s()<>]*\)[^\s()<>]*)*)\)/y;

export function parseChatMarkdown(
  source: string,
  { note = false }: MarkdownOptions = {},
): ChatNode[] {
  const lines = source.split("\n");
  const nodes: ChatNode[] = [];
  let paragraph: string[] = [];

  const flush = () => {
    if (paragraph.length === 0) return;
    const joined = paragraph.join("\n");
    // A note's blocks have margins of their own.
    const text = note ? joined.replace(/^\n+|\n+$/g, "") : joined;
    nodes.push(...parseInline(text, 0, text.length, note));
    paragraph = [];
  };

  // Consecutive lines of one kind, from `index` on.
  const run = (index: number, matches: (line: string) => boolean) => {
    let last = index;
    while (last + 1 < lines.length && matches(lines[last + 1])) last++;
    return lines.slice(index, last + 1);
  };

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];

    if (line.startsWith("```")) {
      const close = lines.findIndex(
        (other, j) => j > i && other.trimEnd() === "```",
      );

      if (close !== -1) {
        flush();
        nodes.push({
          type: "codeblock",
          text: lines.slice(i + 1, close).join("\n"),
        });
        i = close;
        continue;
      }
    }

    if (/^> ?/.test(line)) {
      const quoted = run(i, (other) => /^> ?/.test(other));
      const text = quoted.map((l) => l.replace(/^> ?/, "")).join("\n");
      flush();
      nodes.push({
        type: "quote",
        children: parseInline(text, 0, text.length, note),
      });
      i += quoted.length - 1;
      continue;
    }

    if (note && TASK.test(line)) {
      const items = run(i, (other) => TASK.test(other));
      const first = i;
      flush();
      nodes.push({
        type: "tasks",
        items: items.map((item, index) => {
          const [prefix, box] = TASK.exec(item)!;
          return {
            checked: box !== " ",
            line: first + index,
            children: parseInline(item, prefix.length, item.length, note),
          };
        }),
      });
      i += items.length - 1;
      continue;
    }

    if (/^[-*] /.test(line)) {
      const items = run(
        i,
        (other) => /^[-*] /.test(other) && !(note && TASK.test(other)),
      );
      flush();
      nodes.push({
        type: "list",
        items: items.map((item) => parseInline(item, 2, item.length, note)),
      });
      i += items.length - 1;
      continue;
    }

    if (note) {
      const heading = HEADING.exec(line);

      if (heading) {
        flush();
        nodes.push({
          type: "heading",
          level: heading[1].length as 1 | 2 | 3,
          children: parseInline(line, heading[0].length, line.length, note),
        });
        continue;
      }

      if (SEPARATOR.test(line)) {
        flush();
        nodes.push({ type: "separator" });
        continue;
      }

      if (ORDERED.test(line)) {
        const items = run(i, (other) => ORDERED.test(other));
        flush();
        nodes.push({
          type: "ordered",
          items: items.map((item) => {
            const [prefix, number] = ORDERED.exec(item)!;
            return {
              number: Number(number),
              children: parseInline(item, prefix.length, item.length, note),
            };
          }),
        });
        i += items.length - 1;
        continue;
      }
    }

    paragraph.push(line);
  }

  flush();
  return nodes;
}

/**
 * Whether a backslash here makes the next character plain text: a marker
 * anywhere, a block's own at the start of a line. Any other backslash is
 * kept, `C:\\Users` and `¯\\_(ツ)_/¯` included.
 */
function isEscape(source: string, i: number, note: boolean): boolean {
  if (source[i] !== "\\") return false;
  const next = source[i + 1] ?? "";
  if (next !== "" && "*~|`".includes(next)) return true;
  if (note && next === "[") return true;
  const startsLine = i === 0 || source[i - 1] === "\n";
  return startsLine && next !== "" && (note ? ">-#" : ">-").includes(next);
}

function parseInline(
  source: string,
  start: number,
  end: number,
  note: boolean,
): ChatNode[] {
  const nodes: ChatNode[] = [];
  let text = "";
  let i = start;

  const flush = () => {
    if (text) nodes.push({ type: "text", text });
    text = "";
  };

  while (i < end) {
    if (i + 1 < end && isEscape(source, i, note)) {
      text += source[i + 1];
      i += 2;
      continue;
    }

    if (source[i] === "`") {
      const close = source.indexOf("`", i + 1);

      if (close !== -1 && close < end && close > i + 1) {
        flush();
        nodes.push({ type: "code", text: source.slice(i + 1, close) });
        i = close + 1;
        continue;
      }
    }

    const named = note ? namedLinkAt(source, i, end) : null;

    if (named) {
      flush();
      nodes.push({ type: "link", href: named.href, label: named.label });
      i += named.length;
      continue;
    }

    LINK.lastIndex = i;
    const link = (source[i] === "h" && LINK.exec(source)) || null;

    if (link && i + link[0].length <= end) {
      flush();
      nodes.push({ type: "link", href: link[0] });
      i += link[0].length;
      continue;
    }

    MENTION.lastIndex = i;
    const mention = (source[i] === "#" && MENTION.exec(source)) || null;

    if (mention && i + mention[0].length <= end) {
      flush();
      nodes.push({ type: "mention", title: mention[1], href: mention[2] });
      i += mention[0].length;
      continue;
    }

    USER.lastIndex = i;
    const user = (source[i] === "@" && USER.exec(source)) || null;

    if (user && i + user[0].length <= end) {
      flush();
      nodes.push({ type: "user", label: user[1], href: user[2] });
      i += user[0].length;
      continue;
    }

    EPISODE.lastIndex = i;
    const episode =
      (/[sS]/.test(source[i]) &&
        !WORD.test(source[i - 1] ?? "") &&
        EPISODE.exec(source)) ||
      null;

    if (
      episode &&
      i + episode[0].length <= end &&
      !WORD.test(source[i + episode[0].length] ?? "")
    ) {
      const season = Number(episode[1]);
      const number = Number(episode[2]);
      flush();
      nodes.push({
        type: "episode",
        season,
        episode: number,
        code: episodeCode(season, number),
      });
      i += episode[0].length;
      continue;
    }

    const marker = MARKERS.find(([token]) => source.startsWith(token, i));

    if (marker) {
      const [token, types] = marker;
      const close = findClose(source, token, i + token.length, end);

      if (close !== -1) {
        flush();
        nodes.push(
          ...types.reduceRight<ChatNode[]>(
            (children, type) => [{ type, children }],
            parseInline(source, i + token.length, close, note),
          ),
        );
        i = close + token.length;
        continue;
      }
    }

    text += source[i];
    i++;
  }

  flush();
  return nodes;
}

/** `[label](https://…)`, a private note's: a message could hide where it leads. */
function namedLinkAt(
  source: string,
  i: number,
  end: number,
): { label: string; href: string; length: number } | null {
  if (source[i] !== "[") return null;
  NAMED_LINK.lastIndex = i;
  const match = NAMED_LINK.exec(source);
  if (!match || i + match[0].length > end) return null;
  return { label: match[1], href: match[2], length: match[0].length };
}

/**
 * The closing marker, skipping code spans; an empty pair is no pair, and a
 * lone star with a space on its inner side is a multiplication: `2 * 3 * 4`.
 */
function findClose(
  source: string,
  token: string,
  from: number,
  end: number,
): number {
  if (token === "*" && /\s/.test(source[from] ?? "")) return -1;
  let i = from;

  while (i < end) {
    if (source[i] === "\\" && "*~|`".includes(source[i + 1] ?? " ")) {
      i += 2;
      continue;
    }

    if (source[i] === "`") {
      const close = source.indexOf("`", i + 1);

      if (close !== -1 && close < end) {
        i = close + 1;
        continue;
      }
    }

    if (source.startsWith(token, i) && i > from) {
      // `**` closing a `*` span would read the first star as the end.
      if (token === "*" && source.startsWith("**", i) && i + 2 <= end) {
        i += 2;
        continue;
      }

      if (token === "*" && /\s/.test(source[i - 1])) {
        i++;
        continue;
      }

      // `**bold *italic***`: the inner `*` closes first, the last two stars
      // are the bold's.
      if (token === "**" && source.startsWith("***", i)) {
        return i + 3 <= end ? i + 1 : -1;
      }

      return i + token.length <= end ? i : -1;
    }

    i++;
  }

  return -1;
}

/** How a character of the composer reads while typing, before it's sent. */
export type LiveStyle =
  | "marker"
  | "strong"
  | "em"
  | "strike"
  | "code"
  | "spoiler"
  | "link"
  | "heading1"
  | "heading2"
  | "heading3"
  | "separator";

/**
 * The composer's text styled as it'll read once sent, character by
 * character. Each inline marker also knows the span it opens or closes
 * (`spanOf`, -1 for any other character), so the composer can show a span's
 * markers only while the caret is in it. Read line by line, as most of what
 * people type spans one; a fenced block is code from fence to fence.
 */
export function liveStyles(
  source: string,
  { note = false }: MarkdownOptions = {},
): {
  styles: Set<LiveStyle>[];
  spanOf: number[];
  spans: { from: number; to: number }[];
} {
  const styles = Array.from(
    { length: source.length },
    () => new Set<LiveStyle>(),
  );
  const spanOf = Array.from({ length: source.length }, () => -1);
  const spans: { from: number; to: number }[] = [];

  // The markers around [from, to) belong to one span.
  const span = (from: number, to: number, open: number, close: number) => {
    const index = spans.push({ from, to }) - 1;
    for (let k = from; k < from + open; k++) spanOf[k] = index;
    for (let k = to - close; k < to; k++) spanOf[k] = index;
  };

  const mark = (from: number, to: number, style: LiveStyle) => {
    for (let k = from; k < to; k++) styles[k].add(style);
  };

  const scan = (start: number, end: number) => {
    let i = start;

    while (i < end) {
      if (i + 1 < end && isEscape(source, i, note)) {
        mark(i, i + 1, "marker");
        span(i, i + 2, 1, 0);
        i += 2;
        continue;
      }

      const named = note ? namedLinkAt(source, i, end) : null;

      if (named) {
        const label = i + 1 + named.label.length;
        const to = i + named.length;
        mark(i, i + 1, "marker");
        mark(i + 1, label, "link");
        mark(label, to, "marker");
        span(i, to, 1, to - label);
        i = to;
        continue;
      }

      if (source[i] === "`") {
        const close = source.indexOf("`", i + 1);

        if (close !== -1 && close < end && close > i + 1) {
          mark(i, i + 1, "marker");
          mark(i + 1, close, "code");
          mark(close, close + 1, "marker");
          span(i, close + 1, 1, 1);
          i = close + 1;
          continue;
        }
      }

      LINK.lastIndex = i;
      const link = (source[i] === "h" && LINK.exec(source)) || null;

      if (link && i + link[0].length <= end) {
        i += link[0].length;
        continue;
      }

      const marker = MARKERS.find(([token]) => source.startsWith(token, i));

      if (marker) {
        const [token, types] = marker;
        const close = findClose(source, token, i + token.length, end);

        if (close !== -1) {
          mark(i, i + token.length, "marker");
          mark(close, close + token.length, "marker");
          for (const type of types) mark(i + token.length, close, type);
          span(i, close + token.length, token.length, token.length);
          scan(i + token.length, close);
          i = close + token.length;
          continue;
        }
      }

      i++;
    }
  };

  let offset = 0;
  let fenced = false;

  for (const line of source.split("\n")) {
    const end = offset + line.length;

    if (line.startsWith("```")) {
      mark(offset, end, "marker");
      fenced = !fenced;
    } else if (fenced) {
      mark(offset, end, "code");
    } else if (note && SEPARATOR.test(line)) {
      mark(offset, end, "separator");
      span(offset, end, line.length, 0);
    } else if (note && HEADING.test(line)) {
      const [prefix, hashes] = HEADING.exec(line)!;
      const text = offset + prefix.length;
      mark(offset, text, "marker");
      mark(offset, end, `heading${hashes.length as 1 | 2 | 3}`);
      span(offset, end, prefix.length, 0);
      scan(text, end);
    } else {
      const prefix =
        (note ? (TASK.exec(line) ?? ORDERED.exec(line)) : null) ??
        /^(?:> ?|[-*] )/.exec(line);
      if (prefix) mark(offset, offset + prefix[0].length, "marker");
      scan(offset + (prefix?.[0].length ?? 0), end);
    }

    offset = end + 1;
  }

  return { styles, spanOf, spans };
}

/** One line for a conversation list: spoilers dotted out, markers dropped. */
export function chatPreview(source: string): string {
  return flatten(parseChatMarkdown(source));
}

/** One line for a library's notes column, null without a note. */
export function notePreview(source: string | null): string | null {
  return source && flatten(parseChatMarkdown(source, { note: true }));
}

function flatten(nodes: ChatNode[]): string {
  return nodes
    .map((node) => {
      switch (node.type) {
        case "text":
        case "code":
          return node.text;
        case "codeblock":
          return ` ${node.text} `;
        case "link":
          return node.label ?? node.href;
        case "mention":
          return `#${node.title}`;
        case "user":
          return node.label;
        case "episode":
          return node.code;
        case "spoiler":
          return "•••";
        case "list":
          return ` ${node.items.map(flatten).join(" · ")} `;
        case "ordered":
        case "tasks":
          return ` ${node.items.map((item) => flatten(item.children)).join(" · ")} `;
        case "separator":
          return " ";
        case "heading":
        case "quote":
          return ` ${flatten(node.children)} `;
        default:
          return flatten(node.children);
      }
    })
    .join("")
    .replace(/\s+/g, " ")
    .trim();
}

/** A work mentioned inline, the way a message stores it. */
export function mentionToken(title: string, href: string): string {
  return `#[${title.replace(/[\]\n]/g, " ").trim()}](${href})`;
}

/**
 * The series an episode code in this message points at: the only one the
 * message mentions or carries a card of — or, mentioning none, the series a
 * work's discussion is about (`fallback`). With several, the code links
 * nowhere: guessing the wrong series would be worse.
 */
export function episodeSeries(
  nodes: ChatNode[],
  cardHrefs: string[],
  fallback: string | null = null,
): string | null {
  const series = new Set(cardHrefs.filter(isSeriesHref));

  const visit = (list: ChatNode[]) => {
    for (const node of list) {
      if (node.type === "mention" && isSeriesHref(node.href)) {
        series.add(node.href);
      } else if (node.type === "list") {
        node.items.forEach(visit);
      } else if (node.type === "ordered" || node.type === "tasks") {
        node.items.forEach((item) => visit(item.children));
      } else if ("children" in node) {
        visit(node.children);
      }
    }
  };

  visit(nodes);

  if (series.size === 0) return fallback;
  return series.size === 1 ? [...series][0] : null;
}

/**
 * A comment's text with its mentions as `@[@name](/app/u/name)` tokens, so
 * the parser links them; a mention whose text no longer sits at its offset
 * stays plain.
 */
export function withUserTokens(
  text: string,
  mentions: { username: string; start: number }[],
): string {
  return [...mentions]
    .sort((a, b) => b.start - a.start)
    .reduce((out, { username, start }) => {
      const written = `@${username}`;
      if (out.slice(start, start + written.length) !== written) return out;
      const token = `@[${written}](${profilePath(username)})`;
      return out.slice(0, start) + token + out.slice(start + written.length);
    }, text);
}

/**
 * Where each picked person's `@username` sits in the text about to be sent:
 * the n-th time someone is picked, their n-th `@username` standing as a
 * word. A pick whose mention was erased since is dropped.
 */
export function placeUserMentions(
  text: string,
  picked: { id: string; username: string }[],
): { userId: string; start: number }[] {
  const placed: { userId: string; start: number }[] = [];
  const from = new Map<string, number>();

  for (const { id, username } of picked) {
    const written = `@${username}`;
    let at = text.indexOf(written, from.get(username) ?? 0);

    while (at !== -1) {
      const before = at === 0 ? "" : text[at - 1];
      const after = text[at + written.length] ?? "";
      if (!/[\w@.]/.test(before) && !/\w/.test(after)) break;
      at = text.indexOf(written, at + 1);
    }

    if (at === -1) continue;
    placed.push({ userId: id, start: at });
    from.set(username, at + written.length);
  }

  return placed;
}

function isSeriesHref(href: string): boolean {
  return /^\/app\/media\/(series|anime)\//.test(href);
}

/** The markers the selection bar and the shortcuts wrap a selection in. */
const CHAT_FORMATS = {
  bold: "**",
  italic: "*",
  strike: "~~",
  code: "`",
  spoiler: "||",
} as const;
export type ChatFormat = keyof typeof CHAT_FORMATS;

/**
 * Wraps `value[start..end]` in the format's marker, and gives back the new
 * value with the selection still on the same words.
 */
function wrapSelection(
  value: string,
  start: number,
  end: number,
  format: ChatFormat,
): { value: string; start: number; end: number } {
  const marker = CHAT_FORMATS[format];
  // A double-click takes the space after the word, and `*word *` is no italic.
  const selected = value.slice(start, end);

  if (selected.trim()) {
    start += selected.length - selected.trimStart().length;
    end -= selected.length - selected.trimEnd().length;
  }

  return {
    value:
      value.slice(0, start) +
      marker +
      value.slice(start, end) +
      marker +
      value.slice(end),
    start: start + marker.length,
    end: end + marker.length,
  };
}

/** Bold and italic share the star: `***x***` is both, so they're counted. */
function starsOutside(value: string, start: number, end: number): number {
  let n = 0;
  while (n < 3 && value[start - 1 - n] === "*" && value[end + n] === "*") n++;
  return n;
}

function starsInside(value: string, start: number, end: number): number {
  let n = 0;

  while (
    n < 3 &&
    end - start > 2 * (n + 1) &&
    value[start + n] === "*" &&
    value[end - 1 - n] === "*"
  ) {
    n++;
  }

  return n;
}

function markedBy(stars: number, format: ChatFormat): boolean {
  return format === "bold" ? stars >= 2 : stars % 2 === 1;
}

function isStarFormat(format: ChatFormat): boolean {
  return format === "bold" || format === "italic";
}

/** The format's markers sit right around the selection: `**[gras]**`. */
function markedOutside(
  value: string,
  start: number,
  end: number,
  format: ChatFormat,
): boolean {
  if (isStarFormat(format)) {
    return markedBy(starsOutside(value, start, end), format);
  }

  const marker = CHAT_FORMATS[format];
  return (
    value.slice(Math.max(0, start - marker.length), start) === marker &&
    value.startsWith(marker, end)
  );
}

/** The selection takes its markers in: `[**gras**]`. */
function markedInside(
  value: string,
  start: number,
  end: number,
  format: ChatFormat,
): boolean {
  if (isStarFormat(format)) {
    return markedBy(starsInside(value, start, end), format);
  }

  const marker = CHAT_FORMATS[format];
  return (
    end - start > 2 * marker.length &&
    value.startsWith(marker, start) &&
    value.slice(end - marker.length, end) === marker
  );
}

/** The formats already applied to the selection, for the selection bar. */
export function selectionFormats(
  value: string,
  start: number,
  end: number,
): ChatFormat[] {
  return (Object.keys(CHAT_FORMATS) as ChatFormat[]).filter(
    (format) =>
      markedOutside(value, start, end, format) ||
      markedInside(value, start, end, format),
  );
}

/**
 * Applies the format to the selection, or takes it off when it's already
 * there — the selection bar's buttons and the shortcuts are toggles.
 */
export function toggleFormat(
  value: string,
  start: number,
  end: number,
  format: ChatFormat,
): { value: string; start: number; end: number } {
  const length = CHAT_FORMATS[format].length;

  if (markedOutside(value, start, end, format)) {
    return {
      value:
        value.slice(0, start - length) +
        value.slice(start, end) +
        value.slice(end + length),
      start: start - length,
      end: end - length,
    };
  }

  if (markedInside(value, start, end, format)) {
    return {
      value:
        value.slice(0, start) +
        value.slice(start + length, end - length) +
        value.slice(end),
      start,
      end: end - 2 * length,
    };
  }

  return wrapSelection(value, start, end, format);
}

/** The format a keyboard shortcut asks for, as in Messages' composer. */
export function formatShortcut(event: KeyboardEvent): ChatFormat | null {
  if (!(event.ctrlKey || event.metaKey) || event.altKey) return null;
  const key = event.key.toLowerCase();

  if (event.shiftKey) {
    if (key === "s") return "spoiler";
    if (key === "x") return "strike";
    return null;
  }

  if (key === "b") return "bold";
  if (key === "i") return "italic";
  if (key === "e") return "code";
  return null;
}

/** `/spoiler rest` sends `rest` masked as a whole; anything else goes as typed. */
export function readSlashCommand(value: string): {
  text: string;
  spoiler: boolean;
} {
  const match = /^\/spoiler\s+([\s\S]*)$/.exec(value.trim());
  return match
    ? { text: match[1].trim(), spoiler: true }
    : { text: value.trim(), spoiler: false };
}
