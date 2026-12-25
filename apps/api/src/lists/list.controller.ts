import { ErrorCode } from "@loomkeep/shared/catalog";
import {
  LIST_ITEM_TARGET_TYPES,
  type ListItemTargetType,
  type ListMembershipDto,
  REVIEW_TARGET_DOMAIN,
} from "@loomkeep/shared/contracts";
import {
  Body,
  Controller,
  Delete,
  Get,
  HttpStatus,
  Param,
  Patch,
  Post,
  Put,
  Query,
  UseGuards,
} from "@nestjs/common";
import { ApiCreatedResponse, ApiOkResponse } from "@nestjs/swagger";
import { Throttle } from "@nestjs/throttler";
import {
  CurrentUser,
  type JwtPayload,
} from "../auth/decorators/current-user.decorator";
import { AppException } from "../common/app.exception";
import { UserSummaryResponseDto } from "../common/dto/user-summary-response.dto";
import { REPORT_THROTTLE } from "../common/throttle.constants";
import { SocialFeatureGuard } from "../instance-settings/social-feature.guard";
import { CreateReportBody } from "../reports/dto/create-report.dto";
import { ReportService } from "../reports/report.service";
import { DomainGateService } from "../users/domain-gate.service";
import { AddListItemBody } from "./dto/add-list-item.dto";
import { AddListMemberBody } from "./dto/add-list-member.dto";
import { CreateListBody } from "./dto/create-list.dto";
import { ListDetailResponseDto } from "./dto/list-detail-response.dto";
import { ListItemResponseDto } from "./dto/list-item-response.dto";
import { ListMemberResponseDto } from "./dto/list-member-response.dto";
import { ListResponseDto } from "./dto/list-response.dto";
import { MyListResponseDto } from "./dto/my-list-response.dto";
import { ReorderListItemsBody } from "./dto/reorder-list-items.dto";
import { UpdateListItemBody } from "./dto/update-list-item.dto";
import { UpdateListBody } from "./dto/update-list.dto";
import { ListItemService } from "./list-item.service";
import { ListMemberService } from "./list-member.service";
import { ListService } from "./list.service";

@Controller("lists")
export class ListController {
  constructor(
    private readonly lists: ListService,
    private readonly listItems: ListItemService,
    private readonly members: ListMemberService,
    private readonly reports: ReportService,
    private readonly domainGate: DomainGateService,
  ) {}

  // Owned + editor lists — feeds "Ajouter à une liste" on a work's page, so an
  // editor can add to a shared list, not just their own.
  @Get("editable")
  @ApiOkResponse({ type: MyListResponseDto, isArray: true })
  listEditable(@CurrentUser() user: JwtPayload): Promise<MyListResponseDto[]> {
    return this.lists.listEditable(user.sub);
  }

  @Post()
  @ApiCreatedResponse({ type: ListResponseDto })
  create(
    @CurrentUser() user: JwtPayload,
    @Body() body: CreateListBody,
  ): Promise<ListResponseDto> {
    return this.lists.create(user.sub, body);
  }

  // ListMembershipDto is a dynamic dictionary keyed by list id (value = item
  // id) — no fixed key set to enumerate as named properties (unlike e.g.
  // ImportAvailabilityResponseDto's known-source keys), so this documents
  // the shape directly via a raw schema instead of a response DTO class.
  @Get("me/membership")
  @ApiOkResponse({
    schema: { type: "object", additionalProperties: { type: "string" } },
  })
  membershipFor(
    @CurrentUser() user: JwtPayload,
    @Query("targetType") targetType: string,
    @Query("targetId") targetId: string,
  ): Promise<ListMembershipDto> {
    if (
      !(LIST_ITEM_TARGET_TYPES as readonly string[]).includes(targetType) ||
      !targetId
    ) {
      throw new AppException(
        HttpStatus.BAD_REQUEST,
        ErrorCode.ListInvalidMembershipTarget,
      );
    }

    return this.listItems.membershipFor(
      user.sub,
      targetType as ListItemTargetType,
      targetId,
    );
  }

  // Owner or editor (ListMember) — "me" as in "a list I can edit", not
  // strictly "a list I own".
  @Get("me/:id")
  @ApiOkResponse({ type: ListDetailResponseDto })
  getMine(
    @CurrentUser() user: JwtPayload,
    @Param("id") id: string,
  ): Promise<ListDetailResponseDto> {
    return this.lists.getEditable(user.sub, id);
  }

  @Put(":id")
  @ApiOkResponse({ type: ListResponseDto })
  update(
    @CurrentUser() user: JwtPayload,
    @Param("id") id: string,
    @Body() body: UpdateListBody,
  ): Promise<ListResponseDto> {
    return this.lists.update(user.sub, id, body);
  }

  @Delete(":id")
  remove(
    @CurrentUser() user: JwtPayload,
    @Param("id") id: string,
  ): Promise<void> {
    return this.lists.remove(user.sub, id);
  }

  @Post(":id/items")
  @ApiCreatedResponse({ type: ListItemResponseDto })
  async addItem(
    @CurrentUser() user: JwtPayload,
    @Param("id") id: string,
    @Body() body: AddListItemBody,
  ): Promise<ListItemResponseDto> {
    await this.domainGate.assertEnabled(
      user.sub,
      REVIEW_TARGET_DOMAIN[body.targetType],
    );
    return this.listItems.addItem(user.sub, id, body);
  }

  @Patch(":id/items/:itemId")
  @ApiOkResponse({ type: ListItemResponseDto })
  setItemNote(
    @CurrentUser() user: JwtPayload,
    @Param("id") id: string,
    @Param("itemId") itemId: string,
    @Body() body: UpdateListItemBody,
  ): Promise<ListItemResponseDto> {
    return this.listItems.setItemNote(user.sub, id, itemId, body.note ?? null);
  }

  @Delete(":id/items/:itemId")
  removeItem(
    @CurrentUser() user: JwtPayload,
    @Param("id") id: string,
    @Param("itemId") itemId: string,
  ): Promise<void> {
    return this.listItems.removeItem(user.sub, id, itemId);
  }

  @Put(":id/items/order")
  reorder(
    @CurrentUser() user: JwtPayload,
    @Param("id") id: string,
    @Body() body: ReorderListItemsBody,
  ): Promise<void> {
    return this.listItems.reorder(
      user.sub,
      id,
      body.orderedItemIds,
      body.expectedUpdatedAt,
    );
  }

  // Collaborators are social-gated because granting or revoking access to
  // another user is itself a social feature). Listing/adding are owner-only;
  // removing is owner-only except an editor can remove themselves.

  @Get(":id/members")
  @UseGuards(SocialFeatureGuard)
  @ApiOkResponse({ type: ListMemberResponseDto, isArray: true })
  listMembers(
    @CurrentUser() user: JwtPayload,
    @Param("id") id: string,
  ): Promise<ListMemberResponseDto[]> {
    return this.members.listMembers(user.sub, id);
  }

  /** The owner's friends who could still be added as editors. */
  @Get(":id/members/candidates")
  @UseGuards(SocialFeatureGuard)
  @ApiOkResponse({ type: UserSummaryResponseDto, isArray: true })
  memberCandidates(
    @CurrentUser() user: JwtPayload,
    @Param("id") id: string,
  ): Promise<UserSummaryResponseDto[]> {
    return this.members.memberCandidates(user.sub, id);
  }

  @Post(":id/members")
  @UseGuards(SocialFeatureGuard)
  @ApiCreatedResponse({ type: ListMemberResponseDto })
  addMember(
    @CurrentUser() user: JwtPayload,
    @Param("id") id: string,
    @Body() body: AddListMemberBody,
  ): Promise<ListMemberResponseDto> {
    return this.members.addMember(user.sub, id, body.username);
  }

  @Delete(":id/members/:memberUserId")
  @UseGuards(SocialFeatureGuard)
  removeMember(
    @CurrentUser() user: JwtPayload,
    @Param("id") id: string,
    @Param("memberUserId") memberUserId: string,
  ): Promise<void> {
    return this.members.removeMember(user.sub, id, memberUserId);
  }

  // Muting only means something on a list shared with editors, hence the
  // social gate, like the members routes above.

  @Put(":id/mute")
  @UseGuards(SocialFeatureGuard)
  mute(
    @CurrentUser() user: JwtPayload,
    @Param("id") id: string,
  ): Promise<void> {
    return this.members.setNotificationsMuted(user.sub, id, true);
  }

  @Delete(":id/mute")
  @UseGuards(SocialFeatureGuard)
  unmute(
    @CurrentUser() user: JwtPayload,
    @Param("id") id: string,
  ): Promise<void> {
    return this.members.setNotificationsMuted(user.sub, id, false);
  }

  // Viewer-selected lists are social-gated and visibility-filtered.

  @Get("user/:username")
  @UseGuards(SocialFeatureGuard)
  @ApiOkResponse({ type: MyListResponseDto, isArray: true })
  listForUser(
    @CurrentUser() user: JwtPayload,
    @Param("username") username: string,
  ): Promise<MyListResponseDto[]> {
    return this.lists.listForUser(user.sub, username);
  }

  @Get(":id")
  @UseGuards(SocialFeatureGuard)
  @ApiOkResponse({ type: ListDetailResponseDto })
  async getForViewer(
    @CurrentUser() user: JwtPayload,
    @Param("id") id: string,
  ): Promise<ListDetailResponseDto> {
    const list = await this.lists.getForViewer(user.sub, id);
    if (!list)
      throw new AppException(HttpStatus.NOT_FOUND, ErrorCode.ListNotFound);
    return list;
  }

  @Post(":id/report")
  @UseGuards(SocialFeatureGuard)
  @Throttle(REPORT_THROTTLE)
  async report(
    @CurrentUser() user: JwtPayload,
    @Param("id") id: string,
    @Body() body: CreateReportBody,
  ): Promise<void> {
    // Only a list the reporter can actually see — never confirms a private one exists.
    if (!(await this.lists.getForViewer(user.sub, id)))
      throw new AppException(HttpStatus.NOT_FOUND, ErrorCode.ListNotFound);
    await this.reports.create({
      reporterId: user.sub,
      targetType: "LIST",
      targetId: id,
      category: body.category,
      motif: body.motif,
      reason: body.reason,
    });
  }
}
