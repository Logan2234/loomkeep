import { type StatsDomain } from "@loomkeep/shared/contracts";
import { Domain } from "@loomkeep/shared/enums";
import { Injectable } from "@nestjs/common";
import { BookBrowseService } from "../books/book-browse.service";
import { GameBrowseService } from "../games/game-browse.service";
import { MediaBrowseService } from "../media/media-browse.service";
import { MusicBrowseService } from "../music/music-browse.service";
import { podcastPileItems } from "../podcasts/podcast-backlog.queries";
import { PrismaService } from "../prisma/prisma.service";
import { DomainGateService } from "../users/domain-gate.service";
import type {
  DomainPileResponseDto,
  PileSummaryResponseDto,
} from "../work/dto/pile-summary-response.dto";
import { summarizePile } from "../work/pile.util";
import { filterEnabledDomains } from "./enabled-domains.util";

/**
 * The /stats "Ta pile" row: each enabled domain's pile, unfiltered. Each
 * library with a pile in its header computes its own (the header of its list reuses the same method
 * with the list's filters), so the two figures can never disagree.
 */
@Injectable()
export class PileService {
  constructor(
    private readonly domainGate: DomainGateService,
    private readonly mediaBrowse: MediaBrowseService,
    private readonly gameBrowse: GameBrowseService,
    private readonly bookBrowse: BookBrowseService,
    private readonly musicBrowse: MusicBrowseService,
    private readonly prisma: PrismaService,
  ) {}

  async getPiles(
    userId: string,
    requested: StatsDomain | "ALL",
  ): Promise<DomainPileResponseDto[]> {
    const domains = filterEnabledDomains(
      requested,
      await this.domainGate.getEnabledDomains(userId),
    );

    return Promise.all(
      domains.map(async (domain) => ({
        domain,
        pile: await this.pileOf(userId, domain),
      })),
    );
  }

  private async pileOf(
    userId: string,
    domain: StatsDomain,
  ): Promise<PileSummaryResponseDto> {
    switch (domain) {
      case Domain.MEDIA:
        return this.mediaBrowse.getPile(userId, {});
      case Domain.GAMES:
        return this.gameBrowse.getPile(userId, {});
      case Domain.BOOKS:
        return this.bookBrowse.getPile(userId, {});
      case Domain.MUSIC:
        return this.musicBrowse.getPile(userId, {});
      case Domain.PODCASTS:
        return summarizePile(
          "MINUTES",
          await podcastPileItems(this.prisma, userId),
        );
    }
  }
}
