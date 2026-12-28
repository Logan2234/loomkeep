import type { Prisma } from "@prisma/client";

/** A video work's title and its translations, for `localizedTitle`. */
export const LOCALIZED_TITLE_SELECT = {
  title: true,
  translations: { select: { locale: true, title: true } },
} satisfies Prisma.MediaItemSelect;

/**
 * A work's or an episode's title in `locale`. Only the translations already
 * cached count: a title nobody opened in that language yet stays in English,
 * rather than costing a TMDB call per item.
 */
export function localizedTitle<T extends string | null>(
  item: {
    title: T;
    translations: { locale: string; title: string | null }[];
  },
  locale: string,
): T | string {
  return (
    item.translations.find((t) => t.locale === locale)?.title ?? item.title
  );
}
