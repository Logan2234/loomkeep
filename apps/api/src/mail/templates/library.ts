import type { Locale } from "@loomkeep/shared/catalog";
import { resolveCopyLocale } from "../../common/copy-locale.util";
import { escapeHtml } from "../mail-html";
import {
  type MailLayout,
  UMAMI_LINK_SLUG_EPISODE_NOTIFICATIONS,
} from "../mail-layout";
import { MAIL_COPY } from "../mail.i18n";
import type {
  DigestMailItem,
  PausedReminderItem,
  TemplateBody,
} from "../mail.types";

// Templates about the works someone follows: new episodes, sequels,
// paused works.

export function buildSagaSequel(
  layout: MailLayout,

  locale: Locale,
  title: string,
  saga: string,
  path: string,
  coverUrl: string | null = null,
): TemplateBody {
  const copy = MAIL_COPY[resolveCopyLocale(locale)].sagaSequel;
  const url = `${layout.webOrigin}${path}`;
  return {
    subject: copy.subject(title),
    text: `${copy.intro(title, saga)} ${copy.hint}\n\n${url}`,
    html: layout.wrapEmail(
      locale,
      copy.heading,
      `<p>${escapeHtml(copy.intro(title, saga))}</p>
         ${layout.works([{ title, url: path, coverUrl, detail: saga }])}
         ${layout.note(escapeHtml(copy.hint))}
         ${layout.button(url, copy.button)}`,
      { template: "sagaSequel" },
    ),
  };
}

export function buildPausedReminder(
  layout: MailLayout,

  locale: Locale,
  items: PausedReminderItem[],
): TemplateBody {
  const copy = MAIL_COPY[resolveCopyLocale(locale)].pausedReminder;
  const prefsUrl = `${layout.webOrigin}/app/settings/communications`;
  const listUrl = `${layout.webOrigin}/app/media?status=DORMANT`;
  const lines = items.map((item) => {
    const left =
      item.episodesLeft !== null && item.episodesLeft > 0
        ? copy.episodesLeft(item.episodesLeft)
        : item.pagesLeft !== null && item.pagesLeft > 0
          ? copy.pagesLeft(item.pagesLeft)
          : null;
    const paused = copy.pausedFor(
      Math.max(1, Math.round(item.pausedDays / 7)),
      Math.round(item.pausedDays / 30),
    );
    return {
      item,
      detail: left ? `${left} · ${paused}` : paused,
      released:
        item.releasedSince > 0 ? copy.releasedSince(item.releasedSince) : null,
    };
  });

  const listHtml = layout.works(
    lines.map(({ item, detail, released }) => ({
      title: item.title,
      url: item.url,
      coverUrl: item.coverUrl ?? null,
      detail,
      highlight: released,
    })),
  );
  const listText = lines
    .map(
      ({ item, detail, released }) =>
        `${item.title} — ${detail}${released ? ` · ${released}` : ""}\n${layout.webOrigin}${item.url}`,
    )
    .join("\n\n");
  const subject = copy.subject(items.length);

  return {
    subject,
    text: `${copy.intro}\n\n${listText}\n\n${copy.button}: ${listUrl}\n\n${copy.reason}\n${prefsUrl}`,
    html: layout.wrapEmail(
      locale,
      copy.heading,
      `<p>${escapeHtml(copy.intro)}</p>${listHtml}
         ${layout.button(listUrl, copy.button)}`,
      {
        template: "pausedReminder",
        footer: { type: "communications", preferencesUrl: prefsUrl },
      },
    ),
  };
}

/**
 * One work names the email, several are counted; `period` says whether they
 * came out today or over the past week.
 */
export function buildEpisodeDigest(
  layout: MailLayout,

  locale: Locale,
  items: DigestMailItem[],
  period: "daily" | "weekly",
): TemplateBody {
  const { episodeDigest: copy, layout: shared } =
    MAIL_COPY[resolveCopyLocale(locale)];
  const prefsUrl =
    layout.umamiLink(UMAMI_LINK_SLUG_EPISODE_NOTIFICATIONS) ??
    `${layout.webOrigin}/app/settings/communications`;
  const works = items.map((item) => ({
    title: item.title,
    url: item.url,
    coverUrl: item.coverUrl ?? null,
    detail: item.episode ? copy.episode(item.episode) : item.body,
    highlight: item.seasonFinale ? copy.seasonFinale : null,
  }));
  const subject =
    items.length === 1
      ? copy.oneSubject(items[0].title)
      : period === "weekly"
        ? copy.weekly(items.length)
        : copy.daily(items.length);
  // Sent on Monday mornings, about the week that just ended.
  const intro =
    period === "weekly"
      ? copy.range(layout.dayBefore(locale, 7), layout.dayBefore(locale, 1))
      : null;
  // The calendar holds no podcast episode.
  const calendar = items.some(({ url }) => !url.startsWith("/app/podcasts"));
  const button = calendar
    ? { url: `${layout.webOrigin}/app/calendar`, label: copy.calendar }
    : { url: `${layout.webOrigin}/app/podcasts`, label: copy.podcasts };

  return {
    subject,
    text: [
      intro,
      ...works.map(
        ({ title, detail, highlight, url }) =>
          `${title}${highlight ? ` (${highlight})` : ""} — ${detail}\n${layout.webOrigin}${url}`,
      ),
      `${button.label}: ${button.url}`,
      `${shared.seriesReason}\n${copy.preferences}: ${prefsUrl}`,
    ]
      .filter(Boolean)
      .join("\n\n"),
    html: layout.wrapEmail(
      locale,
      subject,
      `${intro ? `<p>${escapeHtml(intro)}</p>` : ""}
         ${layout.works(works)}
         ${layout.button(button.url, button.label)}`,
      {
        template: "episodeDigest",
        footer: { type: "communications", preferencesUrl: prefsUrl },
      },
    ),
  };
}
