import {
  CreatorSource,
  GameCompanyRole,
  PagedResult,
  StudioKind,
  StudioWorkOrder,
} from "@loomkeep/shared/contracts";
import { Domain, MediaType } from "@loomkeep/shared/enums";
import { Controller, Get, Param, Query } from "@nestjs/common";
import { ApiOkResponse } from "@nestjs/swagger";
import type { JwtPayload } from "../auth/decorators/current-user.decorator";
import { CurrentUser } from "../auth/decorators/current-user.decorator";
import { PagedResponseDto } from "../common/dto/paged-response.dto";
import { safeLang } from "../common/locale.util";
import { parsePageQuery } from "../common/pagination.util";
import { parseEnumParam } from "../common/parse-enum-param.util";
import { LISTED_GAMES_PAGE } from "../games/providers/igdb.provider";
import { DomainGateService } from "../users/domain-gate.service";
import { FranchisePageResponseDto } from "../work/dto/franchise-page-response.dto";
import {
  CreatorWorkResponseDto,
  PersonPageResponseDto,
} from "../work/dto/person-page-response.dto";
import { StudioPageResponseDto } from "../work/dto/studio-page-response.dto";
import { CreatorService } from "./creator.service";

/** The domain a person page belongs to, which the viewer must keep on. */
const PERSON_DOMAIN: Record<CreatorSource, Domain> = {
  [CreatorSource.TMDB]: Domain.MEDIA,
  [CreatorSource.IGDB]: Domain.GAMES,
  [CreatorSource.OPEN_LIBRARY]: Domain.BOOKS,
  [CreatorSource.MUSICBRAINZ]: Domain.MUSIC,
};

@Controller("creators")
export class CreatorsController {
  constructor(
    private readonly creators: CreatorService,
    private readonly domainGate: DomainGateService,
  ) {}

  /** A person's page: identity and works, each with the viewer's status. */
  @Get(":source/person/:id")
  @ApiOkResponse({ type: PersonPageResponseDto })
  async getPerson(
    @CurrentUser() user: JwtPayload,
    @Param("source") sourceParam: string,
    @Param("id") id: string,
    @Query("lang") lang?: string,
  ): Promise<PersonPageResponseDto> {
    const source = parseEnumParam(
      sourceParam.toLowerCase(),
      Object.values(CreatorSource),
      "creator source",
      { caseSensitive: true },
    );
    await this.domainGate.assertEnabled(user.sub, PERSON_DOMAIN[source]);
    return this.creators.getPerson(user.sub, source, id, safeLang(lang));
  }

  /** Who an author is, without their books: quick, where the whole page isn't. */
  @Get("openlibrary/person/:id/profile")
  @ApiOkResponse({ type: PersonPageResponseDto })
  async getAuthorProfile(
    @CurrentUser() user: JwtPayload,
    @Param("id") id: string,
  ): Promise<PersonPageResponseDto> {
    await this.domainGate.assertEnabled(user.sub, Domain.BOOKS);
    return this.creators.getAuthorProfile(id);
  }

  /** A production company (TMDB) or a game company (IGDB): identity and how many works it made. */
  @Get(":source/company/:id")
  @ApiOkResponse({ type: StudioPageResponseDto })
  getCompany(
    @CurrentUser() user: JwtPayload,
    @Param("source") source: string,
    @Param("id") id: string,
    @Query("lang") lang?: string,
  ): Promise<StudioPageResponseDto> {
    return this.studio(user, StudioKind.COMPANY, source, id, lang);
  }

  /**
   * A production company's films or series (`type`), or the games a game
   * company developed or published (`role`), a page at a time.
   */
  @Get(":source/company/:id/works")
  @ApiOkResponse({ type: PagedResponseDto(CreatorWorkResponseDto) })
  async getCompanyWorks(
    @CurrentUser() user: JwtPayload,
    @Param("source") source: string,
    @Param("id") id: string,
    @Query("type") type?: string,
    @Query("role") role?: string,
    @Query("order") order?: string,
    @Query("page") page?: string,
    @Query("lang") lang?: string,
  ): Promise<PagedResult<CreatorWorkResponseDto>> {
    if (this.parseSource(source) !== CreatorSource.IGDB) {
      return this.studioWorks(
        user,
        StudioKind.COMPANY,
        source,
        id,
        { type, order, page },
        lang,
      );
    }

    const query = {
      role: parseEnumParam(
        role ?? "",
        Object.values(GameCompanyRole),
        "company role",
      ),
      order: parseOrder(order),
      page: parsePageQuery(page, undefined, LISTED_GAMES_PAGE).page,
    };
    await this.domainGate.assertEnabled(user.sub, Domain.GAMES);
    return this.creators.getGameCompanyGames(user.sub, id, query);
  }

  /** A network: identity and how many series it aired. */
  @Get(":source/network/:id")
  @ApiOkResponse({ type: StudioPageResponseDto })
  getNetwork(
    @CurrentUser() user: JwtPayload,
    @Param("source") source: string,
    @Param("id") id: string,
    @Query("lang") lang?: string,
  ): Promise<StudioPageResponseDto> {
    return this.studio(user, StudioKind.NETWORK, source, id, lang);
  }

  /** A network's series, a page at a time. */
  @Get(":source/network/:id/works")
  @ApiOkResponse({ type: PagedResponseDto(CreatorWorkResponseDto) })
  getNetworkWorks(
    @CurrentUser() user: JwtPayload,
    @Param("source") source: string,
    @Param("id") id: string,
    @Query("type") type?: string,
    @Query("order") order?: string,
    @Query("page") page?: string,
    @Query("lang") lang?: string,
  ): Promise<PagedResult<CreatorWorkResponseDto>> {
    return this.studioWorks(
      user,
      StudioKind.NETWORK,
      source,
      id,
      { type, order, page },
      lang,
    );
  }

  /** A game franchise: its name and how many games it has. */
  @Get(":source/franchise/:id")
  @ApiOkResponse({ type: FranchisePageResponseDto })
  async getFranchise(
    @CurrentUser() user: JwtPayload,
    @Param("source") source: string,
    @Param("id") id: string,
  ): Promise<FranchisePageResponseDto> {
    const parsed = this.parseSource(source);
    await this.domainGate.assertEnabled(user.sub, Domain.GAMES);
    return this.creators.getFranchise(user.sub, parsed, id);
  }

  /** A game franchise's games, a page at a time. */
  @Get(":source/franchise/:id/works")
  @ApiOkResponse({ type: PagedResponseDto(CreatorWorkResponseDto) })
  async getFranchiseGames(
    @CurrentUser() user: JwtPayload,
    @Param("source") source: string,
    @Param("id") id: string,
    @Query("order") order?: string,
    @Query("page") page?: string,
  ): Promise<PagedResult<CreatorWorkResponseDto>> {
    const parsed = this.parseSource(source);
    const query = {
      order: parseOrder(order),
      page: parsePageQuery(page, undefined, LISTED_GAMES_PAGE).page,
    };
    await this.domainGate.assertEnabled(user.sub, Domain.GAMES);
    return this.creators.getFranchiseGames(user.sub, parsed, id, query);
  }

  private async studio(
    user: JwtPayload,
    kind: StudioKind,
    sourceParam: string,
    id: string,
    lang?: string,
  ): Promise<StudioPageResponseDto> {
    const source = this.parseSource(sourceParam);
    await this.domainGate.assertEnabled(
      user.sub,
      source === CreatorSource.IGDB ? Domain.GAMES : Domain.MEDIA,
    );
    return this.creators.getStudio(user.sub, source, kind, id, safeLang(lang));
  }

  private async studioWorks(
    user: JwtPayload,
    kind: StudioKind,
    sourceParam: string,
    id: string,
    query: { type?: string; order?: string; page?: string },
    lang?: string,
  ): Promise<PagedResult<CreatorWorkResponseDto>> {
    const source = this.parseSource(sourceParam);
    const type = parseEnumParam(
      query.type ?? "",
      [MediaType.MOVIE, MediaType.SERIES],
      "media type",
    );
    const order = parseOrder(query.order);
    // Discover serves 20 titles a page: only the page number is the caller's.
    const { page } = parsePageQuery(query.page, undefined, 20);
    await this.domainGate.assertEnabled(user.sub, Domain.MEDIA);
    return this.creators.getStudioWorks(
      user.sub,
      source,
      kind,
      id,
      { type, order, page },
      safeLang(lang),
    );
  }

  private parseSource(sourceParam: string): CreatorSource {
    return parseEnumParam(
      sourceParam.toLowerCase(),
      Object.values(CreatorSource),
      "creator source",
      { caseSensitive: true },
    );
  }
}

function parseOrder(order?: string): StudioWorkOrder {
  return parseEnumParam(
    order ?? StudioWorkOrder.KNOWN,
    Object.values(StudioWorkOrder),
    "order",
    { caseSensitive: true },
  );
}
