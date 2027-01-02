import { m } from "#lib/paraglide/messages.js";

export type PageMeta = { title: string; description: string };

export type LinkPreview = PageMeta & {
  url: string;
  image: string;
  /** False for a portrait image, which a large card would crop. */
  largeImage?: boolean;
};

const escapeAttribute = (value: string): string =>
  value
    .replaceAll("&", "&amp;")
    .replaceAll('"', "&quot;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");

/** What a link to a screen rendered in the browser shows when shared. */
export function shellPreview(url: URL): LinkPreview {
  const invited =
    url.pathname === "/register" && url.searchParams.has("invite");
  return {
    title: invited
      ? m.site_invite_meta_title()
      : `${m.common_loomkeep()} — ${m.landing_meta_tagline()}`,
    description: invited
      ? m.site_invite_meta_description()
      : m.landing_meta_description(),
    // Without the query string: an invitation's token stays out of previews.
    url: url.origin + url.pathname,
    image: `${url.origin}/og.jpg`,
  };
}

/**
 * The tags as markup, for the pages SvelteKit sends as an empty shell
 * (`ssr = false`), whose `<svelte:head>` only exists once scripts have run,
 * which the bots that build link previews never do.
 */
export function previewTags(preview: LinkPreview): string {
  const tags = [
    ["property", "og:type", "website"],
    ["property", "og:site_name", m.common_loomkeep()],
    ["property", "og:title", preview.title],
    ["property", "og:description", preview.description],
    ["property", "og:url", preview.url],
    ["property", "og:image", preview.image],
    ["name", "description", preview.description],
    [
      "name",
      "twitter:card",
      preview.largeImage === false ? "summary" : "summary_large_image",
    ],
  ];
  return tags
    .map(
      ([attribute, name, content]) =>
        `<meta ${attribute}="${name}" content="${escapeAttribute(content)}" />`,
    )
    .join("");
}
