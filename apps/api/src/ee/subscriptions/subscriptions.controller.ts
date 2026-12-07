import {
  Body,
  Controller,
  Delete,
  Get,
  Headers,
  HttpCode,
  HttpStatus,
  Param,
  ParseIntPipe,
  Put,
  UseGuards,
} from "@nestjs/common";
import { ApiNoContentResponse, ApiOkResponse } from "@nestjs/swagger";
import type { JwtPayload } from "../../auth/decorators/current-user.decorator";
import { CurrentUser } from "../../auth/decorators/current-user.decorator";
import { EeLicenseGuard } from "../licensing/ee-license.guard";
import { SetSubscriptionPriceBody } from "./dto/subscription-price.dto";
import { SubscriptionsBilanResponseDto } from "./dto/subscriptions-bilan-response.dto";
import { SubscriptionsService } from "./subscriptions.service";

/** The premium bilan of the user's streaming services (Réglages › Mes services). */
@UseGuards(EeLicenseGuard)
@Controller("users/me/subscriptions")
export class SubscriptionsController {
  constructor(private readonly subscriptions: SubscriptionsService) {}

  @Get()
  @ApiOkResponse({ type: SubscriptionsBilanResponseDto })
  bilan(
    @CurrentUser() user: JwtPayload,
    @Headers("accept-language") acceptLanguage?: string,
  ): Promise<SubscriptionsBilanResponseDto> {
    return this.subscriptions.bilan(user.sub, acceptLanguage);
  }

  @Put(":providerId/price")
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiNoContentResponse()
  setPrice(
    @CurrentUser() user: JwtPayload,
    @Param("providerId", ParseIntPipe) providerId: number,
    @Body() body: SetSubscriptionPriceBody,
  ): Promise<void> {
    return this.subscriptions.setPrice(user.sub, providerId, body);
  }

  @Delete(":providerId/price")
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiNoContentResponse()
  clearPrice(
    @CurrentUser() user: JwtPayload,
    @Param("providerId", ParseIntPipe) providerId: number,
  ): Promise<void> {
    return this.subscriptions.setPrice(user.sub, providerId, null);
  }
}
