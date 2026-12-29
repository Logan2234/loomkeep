import { Domain } from "@loomkeep/shared/enums";
import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseEnumPipe,
  Post,
  Query,
} from "@nestjs/common";
import { ApiOkResponse } from "@nestjs/swagger";
import {
  CurrentUser,
  type JwtPayload,
} from "../auth/decorators/current-user.decorator";
import { safeLang } from "../common/locale.util";
import { StarterAnswerBody, StarterCardBody } from "./dto/starter-answer.dto";
import { StarterDeckResponseDto } from "./dto/starter-deck-response.dto";
import { StarterLotsResponseDto } from "./dto/starter-lots-response.dto";
import { StarterService } from "./starter.service";

const DECK_DOMAINS = {
  MEDIA: Domain.MEDIA,
  GAMES: Domain.GAMES,
  BOOKS: Domain.BOOKS,
  MUSIC: Domain.MUSIC,
  PODCASTS: Domain.PODCASTS,
} as const;

/** The starter deck (UX-09): best-known works to answer, ten at a time. */
@Controller("starter")
export class StarterController {
  constructor(private readonly starter: StarterService) {}

  @Get(":domain")
  @ApiOkResponse({ type: StarterDeckResponseDto })
  deck(
    @CurrentUser() user: JwtPayload,
    @Param("domain", new ParseEnumPipe(DECK_DOMAINS))
    domain: (typeof DECK_DOMAINS)[keyof typeof DECK_DOMAINS],
    @Query("lang") lang?: string,
  ): Promise<StarterDeckResponseDto> {
    return this.starter.deck(user.sub, domain, safeLang(lang));
  }

  @Post(":domain/lots")
  @ApiOkResponse({ type: StarterLotsResponseDto })
  async finishLot(
    @CurrentUser() user: JwtPayload,
    @Param("domain", new ParseEnumPipe(DECK_DOMAINS))
    domain: (typeof DECK_DOMAINS)[keyof typeof DECK_DOMAINS],
  ): Promise<StarterLotsResponseDto> {
    return { lotsFinished: await this.starter.finishLot(user.sub, domain) };
  }

  @Post("answers")
  @HttpCode(HttpStatus.NO_CONTENT)
  answer(
    @CurrentUser() user: JwtPayload,
    @Body() body: StarterAnswerBody,
  ): Promise<void> {
    return this.starter.answer(user.sub, body);
  }

  @Post("answers/undo")
  @HttpCode(HttpStatus.NO_CONTENT)
  undo(
    @CurrentUser() user: JwtPayload,
    @Body() body: StarterCardBody,
  ): Promise<void> {
    return this.starter.undo(user.sub, body);
  }
}
