import type { Locale } from "@loomkeep/shared/catalog";
import { regionalLocale } from "@loomkeep/shared/catalog";
import { resolveCopyLocale } from "../common/copy-locale.util";
import { DAY_MS } from "../common/date.util";
import { escapeHtml, renderInline } from "./mail-html";
import {
  MailLayout,
  type MailFooter,
  type MailLayoutConfig,
  type WrapOptions,
} from "./mail-layout";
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

/** The frame of the V2's emails: a card on the page, without a banner. */
export class MailLayoutV2 extends MailLayout {
  override readonly v2 = true;

  constructor(
    private readonly look: MailLayoutConfig,
    /** The recipient's, for the times they read; UTC, and said so, without. */
    readonly timezone?: string,
  ) {
    super(look);
  }

  override wrapEmail(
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
    const name = this.look.instanceName || "Loomkeep";
    return `<a href="${escapeHtml(this.siteUrl(footer))}" style="text-decoration:none;"><table role="presentation" cellpadding="0" cellspacing="0"><tr>
      <td style="width:12px;height:24px;background:${AMBER};border-radius:3px;font-size:0;">&nbsp;</td>
      <td style="width:3px;font-size:0;">&nbsp;</td>
      <td valign="bottom" style="width:9px;font-size:0;line-height:0;"><div class="lk-square" style="width:9px;height:9px;border-radius:2px;background:${LIGHT.strong};"></div></td>
      <td class="lk-strong" style="padding-left:10px;font-size:19px;font-weight:700;letter-spacing:-0.3px;color:${LIGHT.strong};">${escapeHtml(name)}</td>
    </tr></table></a>`;
  }

  protected override footerLink(url: string, label: string): string {
    return `<a href="${escapeHtml(url)}" style="display:inline-block;padding:3px 14px 3px 0;color:${LIGHT.dim};text-decoration:underline;">${escapeHtml(label)}</a>`;
  }

  protected override readonly footerSeparator = "";

  override note(html: string): string {
    return `<p class="lk-dim" style="margin:0 0 16px;color:${LIGHT.dim};font-size:14px;line-height:1.6;">${html}</p>`;
  }

  override button(url: string, label: string): string {
    return `<p style="margin:24px 0 8px;"><a class="lk-button" href="${escapeHtml(url)}" style="display:inline-block;max-width:100%;box-sizing:border-box;background:${AMBER};color:${ON_AMBER};text-decoration:none;font-weight:700;font-size:15px;line-height:1.4;padding:13px 22px;border-radius:10px;">${escapeHtml(label)}</a></p>`;
  }

  override fallbackLink(locale: Locale, url: string): string {
    const label = MAIL_COPY[resolveCopyLocale(locale)].layout.fallback;
    return this.note(
      `${escapeHtml(label)}<br><a href="${escapeHtml(url)}" style="text-decoration:underline;overflow-wrap:anywhere;word-break:break-all;">${escapeHtml(url)}</a>`,
    );
  }

  override code(code: string): string {
    return `<p class="lk-box lk-strong" style="margin:22px 0;padding:20px 8px;background:${LIGHT.box};border-radius:12px;text-align:center;font-size:34px;font-weight:700;letter-spacing:8px;line-height:1.2;color:${LIGHT.strong};">${escapeHtml(code)}</p>`;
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

  protected override changelogItem(item: string): string {
    return `<li style="margin:0 0 8px;">${renderInline(item)}</li>`;
  }

  protected override changelogList(items: string): string {
    return `<ul style="margin:0 0 20px;padding:0 0 0 20px;">${items}</ul>`;
  }

  override formatEventDate(locale: Locale, date: Date): string {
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

  /** "Monday 21 December", so many days ago where the recipient lives. */
  dayBefore(locale: Locale, days: number): string {
    return new Intl.DateTimeFormat(regionalLocale(resolveCopyLocale(locale)), {
      weekday: "long",
      day: "numeric",
      month: "long",
      timeZone: this.timezone ?? "UTC",
    }).format(new Date(Date.now() - days * DAY_MS));
  }

  /** As a sentence's start: the date is its own line, without a label. */
  override eventTime(locale: Locale, date: Date): string {
    return capitalized(this.formatEventDate(locale, date));
  }
}
