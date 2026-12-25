import type { Locale } from "@loomkeep/shared/catalog";
import { Injectable } from "@nestjs/common";
import { safeLang } from "../../common/locale.util";
import { MediaTranslationService } from "../../media/media-translation.service";
import { PrismaService } from "../../prisma/prisma.service";
import type { ApiV1TargetResponseDto } from "./dto/api-v1-target-response.dto";
import type { ApiV1WorkResponseDto } from "./dto/api-v1-work-response.dto";

/**
 * Titles in the language a script asks for (`?lang=`), else the account's.
 * Only video titles have translations, and only the ones already cached —
 * the same rule as the web app's lists: a title nobody has opened in that
 * language yet stays in English, rather than costing a TMDB call per item.
 */
@Injectable()
export class WorkTitlesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly translations: MediaTranslationService,
  ) {}

  async languageFor(userId: string, lang: Locale | undefined): Promise<string> {
    if (lang) return lang;
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { locale: true },
    });
    return safeLang(user?.locale) ?? "en";
  }

  /** Swaps each video work's title for its translation, in place. */
  async translateWorks(
    lang: string,
    works: ApiV1WorkResponseDto[],
  ): Promise<void> {
    const media = works.filter((work) => work.domain === "MEDIA");
    const titles = await this.translations.translatedTitles(
      [...new Set(media.map((work) => work.id))],
      lang,
    );
    for (const work of media) work.title = titles.get(work.id) ?? work.title;
  }

  /** Same for list items and reviews: a MEDIA target's id is its work's. */
  async translateTargets(
    lang: string,
    targets: ApiV1TargetResponseDto[],
  ): Promise<void> {
    const media = targets.filter((target) => target.type === "MEDIA");
    const titles = await this.translations.translatedTitles(
      [...new Set(media.map((target) => target.id))],
      lang,
    );

    for (const target of media) {
      target.title = titles.get(target.id) ?? target.title;
    }
  }
}
