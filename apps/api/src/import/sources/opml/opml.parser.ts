import { decodeXml } from "../../xml.util";

/** A podcast app lists at most a few hundred: past this, it isn't one's subscriptions. */
const MAX_FEEDS = 2_000;

/** A subscription, as podcast apps write it in OPML. */
export interface OpmlFeed {
  title: string;
  /** May carry a private access code: never sent anywhere, never logged. */
  url: string;
}

const ATTRIBUTE = /\s*([\w:.-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/y;

/**
 * The feeds of an OPML file, whatever its folders. Only `<outline>` elements
 * with an `xmlUrl` are feeds; the others are the folders.
 */
export function parseOpml(input: string): OpmlFeed[] {
  if (/<!DOCTYPE|<!ENTITY/i.test(input)) {
    throw new Error(
      "XML declarations with external entities are not supported",
    );
  }

  if (!/<opml\b/i.test(input)) throw new Error("This is not an OPML file");

  const feeds = new Map<string, OpmlFeed>();

  for (const element of input.split(/<outline\b/i).slice(1)) {
    const attributes = attributesOf(element);
    const url = attributes.get("xmlurl");
    const title = attributes.get("title") || attributes.get("text");
    // The same show can sit in several folders.
    if (url && title) feeds.set(feedAddress(url), { title, url });
  }

  if (feeds.size === 0) throw new Error("The file lists no podcast");
  if (feeds.size > MAX_FEEDS) throw new Error("The file lists too many feeds");
  return [...feeds.values()];
}

/** The attributes an element starts with, by lowercase name. */
function attributesOf(element: string): Map<string, string> {
  const attributes = new Map<string, string>();
  ATTRIBUTE.lastIndex = 0;

  for (
    let match = ATTRIBUTE.exec(element);
    match;
    match = ATTRIBUTE.exec(element)
  ) {
    const [, name, double, single] = match;
    attributes.set(name.toLowerCase(), decodeXml(double ?? single).trim());
  }

  return attributes;
}

/** What tells two feed addresses apart: not the scheme, `www.` nor a final slash. */
export const feedAddress = (url: string): string =>
  url
    .trim()
    .replace(/^[a-z]+:\/\//i, "")
    .replace(/^www\./i, "")
    .replace(/\/$/, "")
    .toLowerCase();
