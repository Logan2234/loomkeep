/** Repeats stripping so malformed markup cannot expose a new tag after one pass. */
export function stripTags(
  text: string,
  {
    brToNewline = false,
    stripEmptyTags = true,
  }: { brToNewline?: boolean; stripEmptyTags?: boolean } = {},
): string {
  let result = brToNewline ? text.replace(/<br\s*\/?>/gi, "\n") : text;
  let previous: string;
  const tags = stripEmptyTags ? /<[^>]*>/g : /<[^>]+>/g;

  do {
    previous = result;
    result = previous.replace(tags, "");
  } while (result !== previous);

  return result.trim();
}

const HTML_ENTITIES: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: " ",
  lsquo: "‘",
  rsquo: "’",
  sbquo: "‚",
  ldquo: "“",
  rdquo: "”",
  bdquo: "„",
  laquo: "«",
  raquo: "»",
  ndash: "–",
  mdash: "—",
  hellip: "…",
  bull: "•",
  middot: "·",
  deg: "°",
  euro: "€",
  pound: "£",
  copy: "©",
  reg: "®",
  trade: "™",
  iexcl: "¡",
  iquest: "¿",
  szlig: "ß",
  aelig: "æ",
  AElig: "Æ",
  oelig: "œ",
  OElig: "Œ",
  oslash: "ø",
  Oslash: "Ø",
};

/** The combining mark an accented letter's entity ends with: `&eacute;`. */
const ACCENTS: Record<string, string> = {
  grave: "\u0300",
  acute: "\u0301",
  circ: "\u0302",
  tilde: "\u0303",
  uml: "\u0308",
  ring: "\u030A",
  cedil: "\u0327",
};

/** The text of an HTML string without tags; an entity it doesn't know stays as written. */
export function decodeHtmlEntities(text: string): string {
  return text.replace(
    /&(?:#(\d+)|#x([\da-f]+)|([a-z]+));/gi,
    (entity, decimal?: string, hex?: string, name?: string) => {
      if (name) return HTML_ENTITIES[name] ?? accented(name) ?? entity;
      const code = decimal ? Number(decimal) : Number.parseInt(hex!, 16);
      return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : entity;
    },
  );
}

function accented(name: string): string | null {
  const accent = ACCENTS[name.slice(1)];
  const letter = accent && (name[0] + accent).normalize("NFC");
  return letter?.length === 1 ? letter : null;
}
