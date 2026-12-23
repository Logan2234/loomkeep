import { Domain } from "@loomkeep/shared/enums";
import { workPath } from "@loomkeep/shared/rules";
import { HttpStatus, Injectable } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { OpenLibraryProvider } from "../books/providers/open-library.provider";
import { AppException } from "../common/app.exception";
import { webOrigins } from "../common/web-origin.util";
import { IgdbProvider } from "../games/providers/igdb.provider";
import type { MediaSummaryResponseDto } from "../media/dto/media-summary-response.dto";
import { TmdbProvider } from "../media/providers/tmdb.provider";
import { MusicBrainzProvider } from "../music/providers/musicbrainz.provider";
import { PrismaService } from "../prisma/prisma.service";
import { type CatalogLink, parseCatalogLink } from "./link-parser";
import { type ResolvedLinkDto } from "./link.types";

// The hosted instance: its links open on a self-hosted one too.
const HOSTED_INSTANCE_HOST = "loomkeep.app";

const DOMAIN_BY_SECTION: Record<string, Domain> = {
  media: Domain.MEDIA,
  games: Domain.GAMES,
  books: Domain.BOOKS,
  music: Domain.MUSIC,
};

const mediaHref = (media: MediaSummaryResponseDto): ResolvedLinkDto => ({
  domain: Domain.MEDIA,
  href: workPath({
    domain: "MEDIA",
    type: media.type,
    sourceId: media.sourceId,
  }),
});
const gameHref = (igdbId: string): ResolvedLinkDto => ({
  domain: Domain.GAMES,
  href: workPath({ domain: "GAMES", sourceId: igdbId }),
});
const bookHref = (workId: string): ResolvedLinkDto => ({
  domain: Domain.BOOKS,
  href: workPath({ domain: "BOOKS", sourceId: workId }),
});
const musicHref = (releaseGroupId: string): ResolvedLinkDto => ({
  domain: Domain.MUSIC,
  href: workPath({ domain: "MUSIC", sourceId: releaseGroupId }),
});

/**
 * Turns a link shared from another app (UX-05) into the Loomkeep page for the
 * same work. Links whose id is already Loomkeep's own route id map directly;
 * the others (IMDb, Steam, IGDB slugs, Open Library editions and ISBNs,
 * MusicBrainz releases) cost one provider lookup. An AniList link opens the
 * anime only when a work moved off AniList kept that id; a MyAnimeList one
 * is no longer recognized.
 */
@Injectable()
export class LinkResolverService {
  constructor(
    private readonly config: ConfigService,
    private readonly prisma: PrismaService,
    private readonly tmdb: TmdbProvider,
    private readonly igdb: IgdbProvider,
    private readonly openLibrary: OpenLibraryProvider,
    private readonly musicBrainz: MusicBrainzProvider,
  ) {}

  async resolve(url: string): Promise<ResolvedLinkDto | null> {
    const link = parseCatalogLink(url, this.loomkeepHosts());
    if (!link) return null;

    try {
      return await this.pageFor(link);
    } catch (err) {
      // An id the source no longer knows is "not recognized", like an
      // unknown site; a provider outage still surfaces as one.
      if (
        err instanceof AppException &&
        err.getStatus() === HttpStatus.NOT_FOUND
      ) {
        return null;
      }

      throw err;
    }
  }

  /** This instance's own web hostnames (WEB_ORIGIN), plus the hosted one. */
  private loomkeepHosts(): string[] {
    const own = webOrigins(this.config.get<string>("WEB_ORIGIN")).flatMap(
      (origin) => {
        try {
          return [new URL(origin.trim()).hostname.replace(/^www\./, "")];
        } catch {
          return [];
        }
      },
    );
    return [...own, HOSTED_INSTANCE_HOST];
  }

  private async pageFor(link: CatalogLink): Promise<ResolvedLinkDto | null> {
    switch (link.source) {
      case "loomkeep": {
        const section = link.path.split("/")[2];
        return {
          domain: Object.hasOwn(DOMAIN_BY_SECTION, section)
            ? DOMAIN_BY_SECTION[section]
            : null,
          href: link.path,
        };
      }

      case "tmdb":
        return {
          domain: Domain.MEDIA,
          href: workPath({
            domain: "MEDIA",
            type: link.type,
            sourceId: link.id,
          }),
        };

      case "anilist": {
        const media = await this.prisma.mediaItem.findFirst({
          where: {
            canonicalSource: "TMDB",
            externalIds: { some: { source: "ANILIST", externalId: link.id } },
          },
          select: {
            type: true,
            externalIds: {
              where: { source: "TMDB" },
              select: { externalId: true },
            },
          },
        });
        const tmdbId = media?.externalIds[0]?.externalId;
        return tmdbId
          ? {
              domain: Domain.MEDIA,
              href: workPath({
                domain: "MEDIA",
                type: media.type,
                sourceId: tmdbId,
              }),
            }
          : null;
      }

      case "imdb": {
        const found = await this.tmdb.findByImdbId(link.id);
        const media = found.movie ?? found.series;
        if (media) return mediaHref(media);
        return found.episode
          ? {
              domain: Domain.MEDIA,
              href: workPath({
                domain: "MEDIA",
                type: "SERIES",
                sourceId: found.episode.seriesTmdbId,
              }),
            }
          : null;
      }

      case "myanimelist":
        return null;

      case "igdb": {
        const id = await this.igdb.gameIdForSlug(link.slug);
        return id ? gameHref(id) : null;
      }

      case "steam": {
        const id = (await this.igdb.matchSteamAppIds([link.appId])).get(
          link.appId,
        );
        return id ? gameHref(id) : null;
      }

      case "openlibrary-work":
        return bookHref(link.id);

      case "openlibrary-edition": {
        const workId = await this.openLibrary.workIdForEdition(link.id);
        return workId ? bookHref(workId) : null;
      }

      case "isbn": {
        const book = await this.openLibrary.searchByIsbn(link.isbn);
        return book ? bookHref(book.sourceId) : null;
      }

      case "musicbrainz-release-group":
        return musicHref(link.id);

      case "musicbrainz-release": {
        const id = await this.musicBrainz.releaseGroupIdForRelease(link.id);
        return id ? musicHref(id) : null;
      }
    }
  }
}
