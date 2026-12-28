import { regionalLocale, type Locale } from "@loomkeep/shared/catalog";
import { resolveCopyLocale } from "../common/copy-locale.util";
import { DAY_MS } from "../common/date.util";
import {
  escapeHtml,
  renderInline,
  renderQuackbackEmojiAliases,
} from "./mail-html";
import { MAIL_COPY } from "./mail.i18n";

// Light by default; the dark twin is a media query only some mail apps read
// (Apple Mail above all), the others keep or adapt the light one.
const LIGHT = {
  page: "#F4F2EE",
  card: "#FFFFFF",
  box: "#F4F2EE",
  strong: "#1C1712",
  text: "#4A4338",
  dim: "#6B6354",
  link: "#7F5708",
};
const DARK = {
  page: "#0E0F13",
  card: "#17181F",
  box: "#23252E",
  strong: "#F1EFE9",
  text: "#C9CCD4",
  dim: "#A3A8B5",
  link: "#F5B841",
};
const AMBER = "#F5B841";
const ON_AMBER = "#1A1406";

const capitalized = (text: string) =>
  text.charAt(0).toUpperCase() + text.slice(1);

/** A work in a list: its cover, its title, what is said of it. */
export interface MailWork {
  title: string;
  url: string;
  coverUrl: string | null;
  detail: string;
  /** Stands out under the detail. */
  highlight?: string | null;
}

// Umami Link slugs (see UMAMI_LINKS_BASE_URL in .env.example) — fixed
// naming, created once in the Umami dashboard, not per-deployment config.
// "Voir" (new
// episode) and "Se désinscrire" (newsletter) have no slug here: both carry a
// per-notification/per-recipient value in their destination, and a Link is
// always one fixed URL.
export const UMAMI_LINK_SLUG_PASSWORD_CHANGED = "secu-motdepasse";
export const UMAMI_LINK_SLUG_NEW_DEVICE_LOGIN = "secu-connexion";
export const UMAMI_LINK_SLUG_EPISODE_NOTIFICATIONS = "episode-notifs";
export const UMAMI_LINK_SLUG_WELCOME = "bienvenue-app";
export const UMAMI_LINK_SLUG_NEWSLETTER_CHANGELOG = "newsletter-changelog";
export const UMAMI_LINK_SLUG_NEWSLETTER_NOTIFICATIONS = "newsletter-notifs";
export const UMAMI_LINK_SLUG_API_KEY_CREATED = "secu-api-creee";
export const UMAMI_LINK_SLUG_API_KEY_EXPIRING = "secu-api-expiration";
export const UMAMI_LINK_SLUG_API_KEY_LEAKED = "secu-api-fuite";
export const UMAMI_LINK_SLUG_SECURITY_ALERT = "secu-alerte";
export const UMAMI_LINK_SLUG_INACTIVITY = "compte-inactivite";
const UMAMI_LINK_SLUG_HEADER_SITE = "header-site";
const UMAMI_LINK_SLUG_FOOTER_SITE = "footer-site";

export type MailFooter =
  | { type: "classic" }
  | { type: "admin" }
  | { type: "moderation"; decisionId: string }
  | { type: "communications"; preferencesUrl: string }
  | { type: "unsubscribe"; preferencesUrl: string; unsubscribeUrl: string };

export interface WrapOptions {
  template: keyof typeof MAIL_COPY.fr.preheaders;
  eyebrow?: string;
  footer?: MailFooter;
}

/** What every template needs from the instance's configuration. */
export interface MailLayoutConfig {
  /** Public web app origin, for links inside emails (reset, verify…). */
  webOrigin: string;
  /** Where contact and appeal links point. */
  supportAddress: string;
  /** What the header calls the instance. */
  instanceName: string;
  publicApiUrl: string;
  umamiLinksBaseUrl: string | undefined;
}

/**
 * The frame every email shares: a card on the page, its footer, buttons,
 * fallback links and dates, handed to each template (templates/*.ts). The support address and
 * the name are read at each render: an admin edits them without a restart.
 */
export class MailLayout {
  readonly webOrigin: string;
  private readonly publicApiUrl: string;
  /**
   * Base URL for Umami Link short-URLs (see docker-compose.umami.yml) —
   * undefined whenever unset (no Umami deployed, or a self-hoster's own
   * Umami without these Links configured), in which case each build*
   * method below falls back to the direct destination URL. Never hardcode
   * a *.loomkeep.app URL here directly: this code also runs for
   * self-hosters, who don't have (or want) their visitors routed through
   * the official instance's analytics. The slugs themselves (below) are
   * fixed naming, not per-deployment config — adding a Link for a future
   * email is a code change (a new slug constant) plus creating the
   * matching Link in Umami, not a new env var.
   */
  private readonly umamiLinksBaseUrl: string | undefined;

  constructor(
    private readonly config: MailLayoutConfig,
    /** The recipient's, for the times they read; UTC, and said so, without. */
    private readonly timezone?: string,
  ) {
    this.webOrigin = config.webOrigin;
    this.publicApiUrl = config.publicApiUrl;
    this.umamiLinksBaseUrl = config.umamiLinksBaseUrl;
  }

  get supportAddress(): string {
    return this.config.supportAddress;
  }

  formatDay(locale: Locale, date: Date): string {
    return new Intl.DateTimeFormat(regionalLocale(resolveCopyLocale(locale)), {
      dateStyle: "long",
      timeZone: "UTC",
    }).format(date);
  }

  /**
   * Renders the subset of Markdown Quackback's changelog template actually
   * produces (intro paragraph, `## ` section headings, `- `/`* ` bullet
   * lists, inline bold/italic/link spans) — not a general Markdown parser.
   * Anything outside that subset (tables, code blocks, nested lists…) falls
   * through as a plain paragraph rather than being dropped.
   */
  renderChangelogMarkdown(markdown: string): {
    html: string;
    text: string;
  } {
    const htmlBlocks: string[] = [];
    const textLines: string[] = [];
    let listItems: string[] = [];

    const flushList = () => {
      if (listItems.length === 0) return;
      const items = listItems.map((item) => this.changelogItem(item)).join("");
      htmlBlocks.push(this.changelogList(items));
      listItems = [];
    };

    for (const rawLine of renderQuackbackEmojiAliases(markdown).split("\n")) {
      const line = rawLine.trim();

      if (line.length === 0) continue;

      const heading = /^##\s+(.+)/.exec(line);
      const bullet = /^[-*]\s+(.+)/.exec(line);

      if (heading) {
        flushList();
        htmlBlocks.push(
          `<h2 style="font-size:15px;font-weight:700;color:${LIGHT.strong};margin:24px 0 10px;">${renderInline(heading[1])}</h2>`,
        );
        textLines.push(`\n${heading[1]}`);
      } else if (bullet) {
        listItems.push(bullet[1]);
        textLines.push(`• ${bullet[1]}`);
      } else {
        flushList();
        htmlBlocks.push(
          `<p style="margin:0 0 16px;">${renderInline(line)}</p>`,
        );
        textLines.push(line);
      }
    }

    flushList();

    return { html: htmlBlocks.join("\n"), text: textLines.join("\n").trim() };
  }

  private changelogItem(item: string): string {
    return `<li style="margin:0 0 8px;">${renderInline(item)}</li>`;
  }

  private changelogList(items: string): string {
    return `<ul style="margin:0 0 20px;padding:0 0 0 20px;">${items}</ul>`;
  }

  /** Where the header leads; an administrator's stays on their instance. */
  private siteUrl(footer: MailFooter): string {
    return footer.type === "admin"
      ? this.webOrigin
      : (this.umamiLink(UMAMI_LINK_SLUG_HEADER_SITE) ?? this.webOrigin);
  }

  wrapEmail(
    locale: Locale,
    title: string,
    bodyHtml: string,
    options: WrapOptions,
  ): string {
    const footer: MailFooter = options.footer ?? { type: "classic" };
    const preheader =
      MAIL_COPY[resolveCopyLocale(locale)].preheaders[options.template];
    return `<!doctype html>
<html lang="${locale}">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light dark"><meta name="supported-color-schemes" content="light dark">
<style>
  :root { color-scheme:light dark; supported-color-schemes:light dark; }
  .lk-card a { color:${LIGHT.link}; }
  .lk-card .lk-title-link { color:${LIGHT.strong}; }
  .lk-card .lk-button { color:${ON_AMBER}; }
  @media only screen and (max-width:480px) {
    .lk-card { padding:26px 20px 24px !important; }
    .lk-title { font-size:24px !important; }
  }
  @media (prefers-color-scheme:dark) {
    .lk-page { background:${DARK.page} !important; }
    .lk-card { background:${DARK.card} !important; color:${DARK.text} !important; }
    .lk-box { background:${DARK.box} !important; }
    .lk-strong, .lk-card h2, .lk-card strong, .lk-card .lk-title-link { color:${DARK.strong} !important; }
    .lk-square { background:${DARK.strong} !important; }
    .lk-dim, .lk-dim a { color:${DARK.dim} !important; }
    .lk-accent, .lk-card a { color:${DARK.link} !important; }
    .lk-card .lk-button { color:${ON_AMBER} !important; }
  }
</style></head>
<body class="lk-page" style="margin:0;padding:0;background:${LIGHT.page};">
<div class="email-preheader" aria-hidden="true" style="display:none;max-height:0;max-width:0;overflow:hidden;opacity:0;mso-hide:all;">${escapeHtml(preheader)}</div>
<table class="lk-page" role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${LIGHT.page};font-family:Arial,Helvetica,sans-serif;">
  <tr>
    <td align="center" style="padding:28px 12px;">
      <!--[if mso]><table role="presentation" width="560" cellpadding="0" cellspacing="0"><tr><td><![endif]-->
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;table-layout:fixed;">
        <tr><td style="padding:0 8px 20px;">${this.brand(footer)}</td></tr>
        <tr>
          <td class="lk-card" style="padding:32px;background:${LIGHT.card};border-radius:18px;color:${LIGHT.text};font-size:16px;line-height:1.6;overflow-wrap:anywhere;word-wrap:break-word;">
            ${options.eyebrow ? `<p class="lk-dim" style="margin:0 0 6px;font-size:14px;color:${LIGHT.dim};">${escapeHtml(options.eyebrow)}</p>` : ""}
            <h1 class="lk-title lk-strong" style="font-size:26px;line-height:1.2;letter-spacing:-0.5px;margin:0 0 14px;color:${LIGHT.strong};">${escapeHtml(title)}</h1>
            ${bodyHtml}
          </td>
        </tr>
        <tr><td class="lk-dim" style="padding:20px 8px 0;color:${LIGHT.dim};font-size:13px;line-height:1.7;">${this.renderFooter(locale, footer)}</td></tr>
      </table>
      <!--[if mso]></td></tr></table><![endif]-->
    </td>
  </tr>
</table>
</body>
</html>`;
  }

  /** Drawn with table cells: it shows even where images are blocked. */
  private brand(footer: MailFooter): string {
    const name = this.config.instanceName || "Loomkeep";
    return `<a href="${escapeHtml(this.siteUrl(footer))}" style="text-decoration:none;"><table role="presentation" cellpadding="0" cellspacing="0"><tr>
      <td style="width:12px;height:24px;background:${AMBER};border-radius:3px;font-size:0;">&nbsp;</td>
      <td style="width:3px;font-size:0;">&nbsp;</td>
      <td valign="bottom" style="width:9px;font-size:0;line-height:0;"><div class="lk-square" style="width:9px;height:9px;border-radius:2px;background:${LIGHT.strong};"></div></td>
      <td class="lk-strong" style="padding-left:10px;font-size:19px;font-weight:700;letter-spacing:-0.3px;color:${LIGHT.strong};">${escapeHtml(name)}</td>
    </tr></table></a>`;
  }

  private footerLink(url: string, label: string): string {
    return `<a href="${escapeHtml(url)}" style="display:inline-block;padding:3px 14px 3px 0;color:${LIGHT.dim};text-decoration:underline;">${escapeHtml(label)}</a>`;
  }

  renderFooter(locale: Locale, footer: MailFooter): string {
    const copy = MAIL_COPY[resolveCopyLocale(locale)].layout;
    const host = new URL(this.webOrigin).host;
    const link = (url: string, label: string) => this.footerLink(url, label);
    const contact = link(`mailto:${this.supportAddress}`, copy.contact);

    if (footer.type === "admin") {
      return `${escapeHtml(copy.adminReason(host))}<br>${link(`${this.webOrigin}/app/admin`, copy.adminLink)}`;
    }

    if (footer.type === "moderation") {
      const url = new URL(`mailto:${this.supportAddress}`);
      url.searchParams.set("subject", `Loomkeep — ${footer.decisionId}`);
      return `${escapeHtml(copy.appealReason)}<br>${link(url.href, copy.appealLink)}`;
    }

    if (footer.type === "communications" || footer.type === "unsubscribe") {
      const reason =
        footer.type === "unsubscribe"
          ? copy.newsletterReason
          : copy.seriesReason;
      const unsubscribe =
        footer.type === "unsubscribe"
          ? `${link(footer.unsubscribeUrl, copy.unsubscribe)}`
          : "";
      return `${escapeHtml(reason)}<br>${link(footer.preferencesUrl, copy.preferences)}${unsubscribe}${link(`mailto:${this.supportAddress}`, copy.shortContact)}`;
    }

    const siteUrl =
      this.umamiLink(UMAMI_LINK_SLUG_FOOTER_SITE) ?? this.webOrigin;
    return `${link(siteUrl, host)}${contact}`;
  }

  formatEventDate(locale: Locale, date: Date): string {
    const format = new Intl.DateTimeFormat(
      regionalLocale(resolveCopyLocale(locale)),
      {
        dateStyle: "full",
        timeStyle: "short",
        timeZone: this.timezone ?? "UTC",
      },
    ).format(date);
    return this.timezone ? format : `${format} UTC`;
  }

  /** As a sentence's start: the date is its own line, without a label. */
  eventTime(locale: Locale, date: Date): string {
    return capitalized(this.formatEventDate(locale, date));
  }

  /** "Monday 21 December", so many days ago where the recipient lives. */
  dayBefore(locale: Locale, days: number): string {
    return new Intl.DateTimeFormat(regionalLocale(resolveCopyLocale(locale)), {
      weekday: "long",
      day: "numeric",
      month: "long",
      timeZone: this.timezone ?? "UTC",
    }).format(new Date(Date.now() - days * DAY_MS));
  }

  newsletterHeaders(token: string): Record<string, string> | undefined {
    const url = new URL(
      `${this.publicApiUrl}/newsletter/unsubscribe/one-click`,
    );
    if (url.protocol !== "https:") return undefined;
    url.searchParams.set("token", token);
    return {
      "List-Unsubscribe": `<${url.href}>`,
      "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
    };
  }

  fallbackLink(locale: Locale, url: string): string {
    const label = MAIL_COPY[resolveCopyLocale(locale)].layout.fallback;
    return this.note(
      `${escapeHtml(label)}<br><a href="${escapeHtml(url)}" style="text-decoration:underline;overflow-wrap:anywhere;word-break:break-all;">${escapeHtml(url)}</a>`,
    );
  }

  /** The Umami Link short-URL for a slug, or undefined when no base URL is configured. */
  umamiLink(slug: string): string | undefined {
    return this.umamiLinksBaseUrl
      ? `${this.umamiLinksBaseUrl}/${slug}`
      : undefined;
  }

  /** A secondary paragraph, from HTML already escaped. */
  note(html: string): string {
    return `<p class="lk-dim" style="margin:0 0 16px;color:${LIGHT.dim};font-size:14px;line-height:1.6;">${html}</p>`;
  }

  /** A one-time code, set apart. */
  code(code: string): string {
    return `<p class="lk-box lk-strong" style="margin:22px 0;padding:20px 8px;background:${LIGHT.box};border-radius:12px;text-align:center;font-size:34px;font-weight:700;letter-spacing:8px;line-height:1.2;color:${LIGHT.strong};">${escapeHtml(code)}</p>`;
  }

  /** Email-safe button: a styled `<a>`, since `<button>` is unreliable across mail clients. */
  button(url: string, label: string): string {
    return `<p style="margin:24px 0 8px;"><a class="lk-button" href="${escapeHtml(url)}" style="display:inline-block;max-width:100%;box-sizing:border-box;background:${AMBER};color:${ON_AMBER};text-decoration:none;font-weight:700;font-size:15px;line-height:1.4;padding:13px 22px;border-radius:10px;">${escapeHtml(label)}</a></p>`;
  }

  /** What happened, set apart: a title and its lines. */
  facts(title: string, lines: (string | null)[]): string {
    return `<table class="lk-box" role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:20px 0;background:${LIGHT.box};border-radius:12px;"><tr><td style="padding:16px 18px;font-size:15px;line-height:1.7;"><strong class="lk-strong" style="color:${LIGHT.strong};">${escapeHtml(title)}</strong>${lines
      .filter((line) => line !== null)
      .map((line) => `<br>${escapeHtml(line)}`)
      .join("")}</td></tr></table>`;
  }

  works(works: MailWork[]): string {
    const rows = works.map(({ title, url, coverUrl, detail, highlight }) => {
      const href = escapeHtml(`${this.webOrigin}${url}`);
      const cover = coverUrl
        ? `<img src="${escapeHtml(coverUrl)}" width="62" alt="" style="display:block;width:62px;border:0;border-radius:8px;">`
        : `<div class="lk-box" style="width:62px;height:93px;border-radius:8px;background:${LIGHT.box};font-size:0;">&nbsp;</div>`;
      return `<tr>
        <td width="62" valign="top" style="width:62px;padding:0 16px 18px 0;"><a href="${href}">${cover}</a></td>
        <td valign="middle" style="padding-bottom:18px;"><a class="lk-title-link" href="${href}" style="color:${LIGHT.strong};font-weight:700;text-decoration:none;">${escapeHtml(title)}</a><br><span style="font-size:15px;">${escapeHtml(capitalized(detail))}</span>${highlight ? `<br><span class="lk-accent" style="font-size:14px;font-weight:700;color:${LIGHT.link};">${escapeHtml(highlight)}</span>` : ""}</td>
      </tr>`;
    });
    return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:22px 0 0;">${rows.join("")}</table>`;
  }
}
