import { ErrorCode } from "@loomkeep/shared/catalog";
import {
  type AdminUserLibraryKind,
  type AdminUserSort,
  type PagedResult,
  ADMIN_USER_LIBRARY_KINDS,
  ADMIN_USER_SORTS,
} from "@loomkeep/shared/contracts";
import { ModerationMeasure, ReportTargetType } from "@loomkeep/shared/enums";

import {
  Body,
  Controller,
  Delete,
  Get,
  Header,
  HttpCode,
  HttpStatus,
  Param,
  ParseEnumPipe,
  Patch,
  Post,
  Query,
  UseGuards,
} from "@nestjs/common";
import { ApiOkResponse } from "@nestjs/swagger";
import { AccountDeletionService } from "../account/account-deletion.service";
import { DataExportService } from "../account/data-export.service";
import { ScheduledDeletionService } from "../account/scheduled-deletion.service";
import { AuthService } from "../auth/auth.service";
import { AdminOnly } from "../auth/decorators/admin-only.decorator";
import type { JwtPayload } from "../auth/decorators/current-user.decorator";
import { CurrentUser } from "../auth/decorators/current-user.decorator";
import { SessionResponseDto } from "../auth/dto/session-response.dto";
import { RequireRecentAuth } from "../auth/recent-auth.guard";
import { CommentService } from "../comments/comment.service";
import { AdminUserCommentResponseDto } from "../comments/dto/admin-user-comment-response.dto";
import { AppException } from "../common/app.exception";
import { PagedResponseDto } from "../common/dto/paged-response.dto";
import { UserSummaryResponseDto } from "../common/dto/user-summary-response.dto";
import { DEFAULT_PAGE_SIZE, parsePageQuery } from "../common/pagination.util";
import { EntitlementService } from "../entitlements/entitlement.service";
import { GamificationFeatureGuard } from "../gamification/gamification-feature.guard";
import { XpService } from "../gamification/xp.service";
import { MyListResponseDto } from "../lists/dto/my-list-response.dto";
import { ListService } from "../lists/list.service";
import { ModerationReasonBody } from "../reports/dto/moderation-reason.dto";
import { ReportResponseDto } from "../reports/dto/report-response.dto";
import { ModerationDecisionService } from "../reports/moderation-decision.service";
import { ReportService } from "../reports/report.service";
import { MyReviewResponseDto } from "../reviews/dto/my-review-response.dto";
import { ReviewService } from "../reviews/review.service";
import { SecurityEventService } from "../security/security-event.service";
import { FollowService } from "../social/follow.service";
import { UserDataExportResponseDto } from "../users/dto/data-export/user-data-export-response.dto";
import { AdminUsersService } from "./admin-users.service";
import { AdjustAdminUserXpDto } from "./dto/adjust-admin-user-xp.dto";
import { AdminPasswordResetUrlResponseDto } from "./dto/admin-password-reset-url-response.dto";
import { AdminUserDetailResponseDto } from "./dto/admin-user-detail-response.dto";
import { AdminUserLibraryEntryResponseDto } from "./dto/admin-user-library-entry-response.dto";
import { AdminUserLibraryStatsResponseDto } from "./dto/admin-user-library-stats-response.dto";
import { AdminUserOptionResponseDto } from "./dto/admin-user-option-response.dto";
import { AdminUserPlanResponseDto } from "./dto/admin-user-plan-response.dto";
import { AdminUserResponseDto } from "./dto/admin-user-response.dto";
import { AdminUserRoleResponseDto } from "./dto/admin-user-role-response.dto";
import { AdminUserXpResponseDto } from "./dto/admin-user-xp-response.dto";
import { UpdateAdminUserPlanDto } from "./dto/update-admin-user-plan.dto";
import { UpdateAdminUserRoleDto } from "./dto/update-admin-user-role.dto";

/** Route values accepted for a library tile, in the shape `ParseEnumPipe` takes. */
const LIBRARY_KINDS_ENUM = Object.fromEntries(
  ADMIN_USER_LIBRARY_KINDS.map((kind) => [kind, kind]),
);

/** Account administration: listing, role, data export and sessions. */
@AdminOnly()
@Controller("admin")
export class AdminUsersController {
  constructor(
    private readonly authService: AuthService,
    private readonly dataExport: DataExportService,
    private readonly securityEvents: SecurityEventService,
    private readonly reviews: ReviewService,
    private readonly comments: CommentService,
    private readonly follows: FollowService,
    private readonly reports: ReportService,
    private readonly lists: ListService,
    private readonly moderationDecisions: ModerationDecisionService,
    private readonly entitlements: EntitlementService,
    private readonly xp: XpService,
    private readonly accountDeletion: AccountDeletionService,
    private readonly scheduledDeletions: ScheduledDeletionService,
    private readonly adminUsers: AdminUsersService,
  ) {}

  /**
   * Registered accounts, most recently created first — filterable by free-text
   * search (email/username/displayName) and by role/verification/activity, paginated.
   */
  @Get("users")
  @ApiOkResponse({ type: PagedResponseDto(AdminUserResponseDto) })
  listUsers(
    @Query("search") search?: string,
    @Query("filter") filter?: string,
    @Query("page") page?: string,
    @Query("limit") limit?: string,
    @Query("createdFrom") createdFrom?: string,
    @Query("createdTo") createdTo?: string,
    @Query("activeFrom") activeFrom?: string,
    @Query("activeTo") activeTo?: string,
    @Query("mfa") mfa?: string,
    @Query("newsletter") newsletter?: string,
    @Query("push") push?: string,
    @Query("session") session?: string,
    @Query("domain") domain?: string,
    @Query("sort") sort?: string,
    @Query("dir") dir?: string,
  ): Promise<PagedResult<AdminUserResponseDto>> {
    return this.adminUsers.list(
      {
        search,
        filter,
        createdFrom,
        createdTo,
        activeFrom,
        activeTo,
        mfa,
        newsletter,
        push,
        session,
        domain,
      },
      ADMIN_USER_SORTS.includes(sort as AdminUserSort)
        ? (sort as AdminUserSort)
        : "created",
      dir !== "asc",
      parsePageQuery(page, limit, DEFAULT_PAGE_SIZE),
    );
  }

  /** Everything the account page shows beyond the table row. */
  @Get("users/:userId")
  @ApiOkResponse({ type: AdminUserDetailResponseDto })
  getUser(
    @Param("userId") userId: string,
  ): Promise<AdminUserDetailResponseDto> {
    return this.adminUsers.detail(userId);
  }

  /** Compact server-searched account list for admin pickers. */
  @Get("users/options")
  @ApiOkResponse({ type: PagedResponseDto(AdminUserOptionResponseDto) })
  listUserOptions(
    @Query("search") search?: string,
    @Query("page") page?: string,
    @Query("limit") limit?: string,
  ): Promise<PagedResult<AdminUserOptionResponseDto>> {
    return this.adminUsers.options(search, parsePageQuery(page, limit, 20));
  }

  /**
   * Sets the target account's role. Guarded against the one lockout risk
   * that matters here: an admin demoting themselves, which would strand them
   * outside the panel (the ADMIN_EMAIL bootstrap would eventually re-promote
   * them on next login, but not before).
   */
  @RequireRecentAuth()
  @Patch("users/:userId/role")
  @ApiOkResponse({ type: AdminUserRoleResponseDto })
  async updateUserRole(
    @Param("userId") userId: string,
    @Body() dto: UpdateAdminUserRoleDto,
    @CurrentUser() admin: JwtPayload,
  ): Promise<AdminUserRoleResponseDto> {
    if (userId === admin.sub && dto.role !== "ADMIN") {
      throw new AppException(
        HttpStatus.BAD_REQUEST,
        ErrorCode.AdminCannotSelfDemote,
        undefined,
        "Cannot remove your own admin access",
      );
    }

    return { role: await this.adminUsers.setRole(userId, dto.role) };
  }

  /**
   * Sets the target account's plan (docs/adr/0001-open-core-agpl.md) — the
   * only way to grant premium today, no billing wired up yet. Recorded with
   * source ADMIN_GRANT (see EntitlementService#setPlan).
   */
  @Patch("users/:userId/plan")
  @ApiOkResponse({ type: AdminUserPlanResponseDto })
  async updateUserPlan(
    @Param("userId") userId: string,
    @Body() dto: UpdateAdminUserPlanDto,
  ): Promise<AdminUserPlanResponseDto> {
    const entitlement = await this.entitlements.setPlan(
      userId,
      dto.plan,
      dto.expiresAt ? new Date(dto.expiresAt) : null,
    );
    return {
      plan: entitlement.plan,
      expiresAt: entitlement.expiresAt?.toISOString() ?? null,
    };
  }

  /**
   * Adds or removes XP by hand — to fix an anomaly, or to reward a report.
   * An admin may adjust their own account. Undone by an adjustment of the
   * opposite sign. 404 while gamification is off, like its other endpoints.
   */
  @Post("users/:userId/xp-adjustments")
  @UseGuards(GamificationFeatureGuard)
  @ApiOkResponse({ type: AdminUserXpResponseDto })
  @HttpCode(HttpStatus.OK)
  async adjustUserXp(
    @Param("userId") userId: string,
    @Body() dto: AdjustAdminUserXpDto,
  ): Promise<AdminUserXpResponseDto> {
    await this.adminUsers.requireAccount(userId);
    return { xp: await this.xp.adjust(userId, dto.amount) };
  }

  /** Full portable dump of one account's data (GDPR "download my data"), admin-triggered. */
  @Get("users/:userId/export")
  @ApiOkResponse({ type: UserDataExportResponseDto })
  getUserExport(
    @Param("userId") userId: string,
  ): Promise<UserDataExportResponseDto> {
    return this.dataExport.buildExport(userId);
  }

  /** Reviews the account has written, with resolved targets. */
  @Get("users/:userId/reviews")
  @ApiOkResponse({ type: MyReviewResponseDto, isArray: true })
  getUserReviews(
    @Param("userId") userId: string,
  ): Promise<MyReviewResponseDto[]> {
    return this.reviews.listMine(userId);
  }

  /** Comments the account has authored (excluding deleted). */
  @Get("users/:userId/comments")
  @ApiOkResponse({ type: AdminUserCommentResponseDto, isArray: true })
  getUserComments(
    @Param("userId") userId: string,
  ): Promise<AdminUserCommentResponseDto[]> {
    return this.comments.listByAuthor(userId);
  }

  /** Accepted followers of the account. Bypasses visibility — admin-only view. */
  @Get("users/:userId/followers")
  @ApiOkResponse({ type: UserSummaryResponseDto, isArray: true })
  getUserFollowers(
    @Param("userId") userId: string,
  ): Promise<UserSummaryResponseDto[]> {
    return this.follows.listFollowers(userId);
  }

  /** Accounts this user follows (accepted). Bypasses visibility — admin-only view. */
  @Get("users/:userId/following")
  @ApiOkResponse({ type: UserSummaryResponseDto, isArray: true })
  getUserFollowing(
    @Param("userId") userId: string,
  ): Promise<UserSummaryResponseDto[]> {
    return this.follows.listFollowing(userId);
  }

  /** Reports filed against this account, directly or against a comment they authored. */
  @Get("users/:userId/reports-against")
  @ApiOkResponse({ type: ReportResponseDto, isArray: true })
  getUserReportsAgainst(
    @Param("userId") userId: string,
  ): Promise<ReportResponseDto[]> {
    return this.reports.listAgainstUser(userId);
  }

  /**
   * Every list the account can access — owned or granted via ListMember —
   * regardless of visibility (admin view). `role` on each row tells owned
   * apart from invited-as-editor.
   */
  @Get("users/:userId/lists")
  @ApiOkResponse({ type: MyListResponseDto, isArray: true })
  getUserLists(@Param("userId") userId: string): Promise<MyListResponseDto[]> {
    return this.lists.listEditable(userId);
  }

  /** Compact library breakdown for the account drawer. */
  @Get("users/:userId/library-stats")
  @ApiOkResponse({ type: AdminUserLibraryStatsResponseDto })
  getUserLibraryStats(
    @Param("userId") userId: string,
  ): Promise<AdminUserLibraryStatsResponseDto> {
    return this.adminUsers.libraryStats(userId);
  }

  /**
   * The works behind one tile of the library stats, most recently added first.
   * Paginated: a library can hold thousands of works.
   */
  @Get("users/:userId/library/:kind")
  @ApiOkResponse({
    type: PagedResponseDto(AdminUserLibraryEntryResponseDto),
  })
  getUserLibrary(
    @Param("userId") userId: string,
    @Param("kind", new ParseEnumPipe(LIBRARY_KINDS_ENUM))
    kind: AdminUserLibraryKind,
    @Query("page") page?: string,
    @Query("limit") limit?: string,
  ): Promise<PagedResult<AdminUserLibraryEntryResponseDto>> {
    return this.adminUsers.library(
      userId,
      kind,
      parsePageQuery(page, limit, 50),
    );
  }

  /** Signed-in devices for one account, most recently active first. */
  @Get("users/:userId/sessions")
  @ApiOkResponse({ type: SessionResponseDto, isArray: true })
  listUserSessions(
    @Param("userId") userId: string,
  ): Promise<SessionResponseDto[]> {
    return this.authService.listSessions(userId);
  }

  /** Revokes one device for an account (forced logout). */
  @HttpCode(HttpStatus.NO_CONTENT)
  @Delete("users/:userId/sessions/:sessionId")
  async revokeUserSession(
    @Param("userId") userId: string,
    @Param("sessionId") sessionId: string,
  ): Promise<void> {
    await this.authService.revokeSession(userId, sessionId);
  }

  /** Revokes every device for an account in one go (forced logout everywhere). */
  @HttpCode(HttpStatus.NO_CONTENT)
  @Delete("users/:userId/sessions")
  async revokeAllUserSessions(@Param("userId") userId: string): Promise<void> {
    await this.authService.revokeAllSessions(userId);
  }

  /** Lifts a moderation suspension before its end date. */
  @HttpCode(HttpStatus.NO_CONTENT)
  @Post("users/:userId/reactivate")
  async reactivateUser(@Param("userId") userId: string): Promise<void> {
    await this.adminUsers.reactivate(userId);
  }

  /**
   * Cancels a self-requested deletion, for someone who asked support to.
   * The account is told by email: it wasn't them who clicked.
   */
  @HttpCode(HttpStatus.NO_CONTENT)
  @Post("users/:userId/deletion/cancel")
  cancelScheduledDeletion(@Param("userId") userId: string): Promise<void> {
    return this.scheduledDeletions.cancelByAdmin(userId);
  }

  /** Re-sends the account's email-verification link. No-op target: already-verified accounts 400. */
  @HttpCode(HttpStatus.NO_CONTENT)
  @Post("users/:userId/resend-verification")
  async resendVerification(@Param("userId") userId: string): Promise<void> {
    await this.authService.resendVerificationEmail(userId);
  }

  /** Sends the account a password-reset link, same flow as "forgot password". */
  @HttpCode(HttpStatus.NO_CONTENT)
  @Post("users/:userId/reset-password-link")
  async sendPasswordResetLink(@Param("userId") userId: string): Promise<void> {
    const { email } = await this.adminUsers.requireAccount(userId);
    await this.authService.requestPasswordReset(email, { required: true });
  }

  /**
   * On an instance without e-mail, the reset link itself, to pass on to its
   * owner. Refused (409) once the instance can send it.
   */
  @RequireRecentAuth()
  @Post("users/:userId/reset-password-url")
  @Header("Cache-Control", "no-store")
  @ApiOkResponse({ type: AdminPasswordResetUrlResponseDto })
  async issuePasswordResetUrl(
    @Param("userId") userId: string,
    @CurrentUser() admin: JwtPayload,
  ): Promise<AdminPasswordResetUrlResponseDto> {
    const { url, username } =
      await this.authService.issuePasswordResetUrl(userId);
    await this.securityEvents.record({
      type: "PASSWORD_RESET_LINK_ISSUED",
      userId: admin.sub,
      detail: username,
    });

    return { url };
  }

  /**
   * Permanently deletes an account and all its data. An admin can't delete
   * their own account this way (no lockout escape hatch) — self-deletion
   * stays on the password-confirmed /settings flow. Sends the DSA art. 17
   * notice (email only — there's no account left for an in-app one) before
   * the row is gone.
   */
  @RequireRecentAuth()
  @HttpCode(HttpStatus.NO_CONTENT)
  @Delete("users/:userId")
  async deleteUser(
    @Param("userId") userId: string,
    @CurrentUser() admin: JwtPayload,
    @Body() body: ModerationReasonBody,
  ): Promise<void> {
    if (userId === admin.sub) {
      throw new AppException(
        HttpStatus.BAD_REQUEST,
        ErrorCode.AdminCannotSelfDelete,
        undefined,
        "Use the /settings account-deletion flow for your own account",
      );
    }

    const user = await this.adminUsers.requireAccount(userId);

    await this.moderationDecisions.record({
      measure: ModerationMeasure.ACCOUNT_DELETED,
      targetType: ReportTargetType.USER,
      targetId: userId,
      subjectUserId: userId,
      subjectEmail: user.email,
      subjectLocale: user.locale,
      subjectUsername: user.username,
      legalBasis: body.legalBasis,
      reasonText: body.reasonText,
      tosClause: body.tosClause ?? "",
      decidedById: admin.sub,
    });

    await this.accountDeletion.deleteAccount(
      userId,
      "admin",
      "Deleted from the admin panel",
    );
  }
}
