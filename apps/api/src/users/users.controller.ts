import {
  Body,
  Controller,
  Delete,
  Get,
  Headers,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Put,
  Query,
  Res,
} from "@nestjs/common";
import { ApiCreatedResponse, ApiOkResponse } from "@nestjs/swagger";
import { Throttle } from "@nestjs/throttler";
import type { FastifyReply } from "fastify";
import { MigrationExportService } from "../account/migration-export.service";
import { ScheduledDeletionService } from "../account/scheduled-deletion.service";
import type { JwtPayload } from "../auth/decorators/current-user.decorator";
import { CurrentUser } from "../auth/decorators/current-user.decorator";
import { Public } from "../auth/decorators/public.decorator";
import { RequireRecentAuth } from "../auth/recent-auth.guard";
import {
  EXPORT_THROTTLE,
  SENSITIVE_ACTION_THROTTLE,
} from "../common/throttle.constants";
import type { EntitlementDto } from "../entitlements/entitlement.types";
import { SocialProfileResponseDto } from "../social/dto/social-profile-response.dto";
import { AccountDataOverviewService } from "./account-data-overview.service";
import { AccountDeletionSummaryService } from "./account-deletion-summary.service";
import { AccountDataOverviewResponseDto } from "./dto/account-data-overview-response.dto";
import { AccountDeletionScheduleResponseDto } from "./dto/account-deletion-schedule-response.dto";
import { AccountDeletionSummaryResponseDto } from "./dto/account-deletion-summary-response.dto";
import {
  CancelAccountDeletionDto,
  ScheduleAccountDeletionDto,
} from "./dto/account-deletion.dto";
import { ChangeEmailDto } from "./dto/change-email.dto";
import { ChangePasswordDto } from "./dto/change-password.dto";
import { ConfirmEmailChangeDto } from "./dto/confirm-email-change.dto";
import { CsvExportResponseDto } from "./dto/csv-export-response.dto";
import { UserDataExportResponseDto } from "./dto/data-export/user-data-export-response.dto";
import { EntitlementResponseDto } from "./dto/entitlement-response.dto";
import { HomeLayoutBody, HomePhoneLayoutBody } from "./dto/home-layout.dto";
import { MigrationExportResponseDto } from "./dto/migration-export-response.dto";
import { SetAcquisitionSourceDto } from "./dto/set-acquisition-source.dto";
import { UpdateUserDto } from "./dto/update-user.dto";
import { UpdateUsernameDto } from "./dto/update-username.dto";
import { UploadAvatarDto } from "./dto/upload-avatar.dto";
import { UserResponseDto } from "./dto/user-response.dto";
import { UsernameAvailabilityResponseDto } from "./dto/username-availability-response.dto";
import { WidgetTokenResponseDto } from "./dto/widget-token-response.dto";
import { UsersService } from "./users.service";

// Once carried out, the deletion can't be undone: the web always asks for a
// confirmation first, and the server takes none older than this.
const DELETE_ACCOUNT_REAUTH_MS = 2 * 60 * 1000;

@Controller("users")
export class UsersController {
  constructor(
    private readonly users: UsersService,
    private readonly deletionSummaries: AccountDeletionSummaryService,
    private readonly migrationExport: MigrationExportService,
    private readonly scheduledDeletions: ScheduledDeletionService,
    private readonly dataOverview: AccountDataOverviewService,
  ) {}

  @Get("me")
  @ApiOkResponse({ type: UserResponseDto })
  getMe(@CurrentUser() payload: JwtPayload): Promise<UserResponseDto> {
    return this.users.getMe(payload.sub);
  }

  /**
   * Your own profile. Deliberately served here rather than through
   * `GET /social/users/:username`: that whole controller sits behind
   * `SocialFeatureGuard`, so on a SOCIAL_ENABLED=false instance the profile
   * page — level, XP, streak, per-domain counts, none of them social — had
   * no endpoint at all and rendered as "not found".
   */
  @Get("me/profile")
  @ApiOkResponse({ type: SocialProfileResponseDto })
  getMyProfile(
    @CurrentUser() payload: JwtPayload,
  ): Promise<SocialProfileResponseDto> {
    return this.users.getMyProfile(payload.sub);
  }

  /**
   * Signs a short-lived (5 min) SSO token for Quackback's feedback widget
   * "Verified identity only" mode — the widget trusts this signature
   * instead of asking the visitor to type in their own email. Re-signed on
   * every call rather than cached, since it always expires quickly anyway.
   */
  @Get("me/widget-token")
  @ApiOkResponse({ type: WidgetTokenResponseDto })
  getWidgetToken(
    @CurrentUser() payload: JwtPayload,
  ): Promise<WidgetTokenResponseDto> {
    return this.users.getWidgetToken(payload.sub, payload.email);
  }

  /**
   * Public (no auth) so a plain `<img src>` can load it — the SPA's auth
   * cookies are unnecessary for a public avatar. Cuids are
   * unguessable enough that this doesn't leak anything the id itself doesn't.
   */
  @Public()
  @Get(":id/avatar")
  async getAvatar(
    @Param("id") id: string,
    @Res() reply: FastifyReply,
  ): Promise<void> {
    const { avatar, avatarMimeType } = await this.users.getAvatar(id);

    reply
      .header("Cache-Control", "public, max-age=31536000, immutable")
      // helmet is registered app-wide and defaults to
      // `Cross-Origin-Resource-Policy: same-origin`, which blocks this image
      // whenever the web app is served from another origin — the dev setup
      // (:5173 calling :3000) and any deployment where the API is on its own
      // host. Firefox reports it as NS_ERROR_DOM_CORP_FAILED. Relaxed here
      // only: an avatar is a public image, unlike every JSON response.
      .header("Cross-Origin-Resource-Policy", "cross-origin")
      .type(avatarMimeType)
      .send(avatar);
  }

  /** Replaces the account's profile picture. */
  @Patch("me/avatar")
  @ApiOkResponse({ type: UserResponseDto })
  uploadAvatar(
    @CurrentUser() payload: JwtPayload,
    @Body() dto: UploadAvatarDto,
  ): Promise<UserResponseDto> {
    return this.users.uploadAvatar(payload.sub, dto);
  }

  /** Clears the profile picture — the client falls back to the identicon. */
  @Delete("me/avatar")
  @ApiOkResponse({ type: UserResponseDto })
  deleteAvatar(@CurrentUser() payload: JwtPayload): Promise<UserResponseDto> {
    return this.users.deleteAvatar(payload.sub);
  }

  /**
   * Full portable dump of the account's data (GDPR "download my data").
   *
   * Tightly throttled: one call fans out into two dozen unbounded queries and
   * serialises the whole account into a single response, so the default 60/min
   * budget is enough to take the instance down from one signed-in session.
   * One per hour: the dump is a full snapshot, there is no reason to want a
   * second one within the hour. That limit lives in UsersService#exportData,
   * after the re-auth check: the global throttle runs before route guards.
   * Re-auth because a stolen session would otherwise walk away with the
   * whole account in one call.
   */
  @RequireRecentAuth()
  @Get("me/export")
  @ApiOkResponse({ type: UserDataExportResponseDto })
  exportData(
    @CurrentUser() payload: JwtPayload,
  ): Promise<UserDataExportResponseDto> {
    return this.users.exportData(payload.sub);
  }

  /**
   * Flat per-domain CSV, meant for migrating to another tool rather than the
   * GDPR dump above. Deliberately not gated by `enabledDomains` — a domain the
   * user hid from their own nav is still theirs to export.
   *
   * Looser than the GDPR dump above: this reads one domain at a time, so it's
   * a fraction of the cost — but still far from free.
   */
  @Throttle(EXPORT_THROTTLE)
  @Get("me/export.csv")
  @ApiOkResponse({ type: CsvExportResponseDto })
  exportCsv(
    @CurrentUser() payload: JwtPayload,
    @Query("domain") domainParam: string,
  ): Promise<CsvExportResponseDto> {
    return this.users.exportCsv(payload.sub, domainParam);
  }

  /**
   * Films in Letterboxd's import format. `reviews=true` adds the review
   * texts — opt-in, since they become public once imported there.
   */
  @Throttle(EXPORT_THROTTLE)
  @Get("me/export/letterboxd")
  @ApiOkResponse({ type: MigrationExportResponseDto })
  async exportLetterboxd(
    @CurrentUser() payload: JwtPayload,
    @Query("reviews") reviews?: string,
  ): Promise<MigrationExportResponseDto> {
    return {
      files: await this.migrationExport.buildLetterboxd(
        payload.sub,
        reviews === "true",
      ),
    };
  }

  /** Books in Goodreads' export format, which StoryGraph imports too. */
  @Throttle(EXPORT_THROTTLE)
  @Get("me/export/goodreads")
  @ApiOkResponse({ type: MigrationExportResponseDto })
  async exportGoodreads(
    @CurrentUser() payload: JwtPayload,
    @Query("reviews") reviews?: string,
  ): Promise<MigrationExportResponseDto> {
    return {
      files: await this.migrationExport.buildGoodreads(
        payload.sub,
        reviews === "true",
      ),
    };
  }

  /**
   * The user's real plan (not gated by `premium-features` — see
   * `EntitlementService#isEffectivelyPremium`) so the web can decide what to
   * lock: `showLock = flag on && !isPremium`.
   */
  @Get("me/entitlement")
  @ApiOkResponse({ type: EntitlementResponseDto })
  getMyEntitlement(
    @CurrentUser() payload: JwtPayload,
  ): Promise<EntitlementDto> {
    return this.users.getMyEntitlement(payload.sub);
  }

  /** Marks the mandatory first-run onboarding wizard as done. Idempotent. */
  @Post("me/complete-onboarding")
  @ApiCreatedResponse({ type: UserResponseDto })
  completeOnboarding(
    @CurrentUser() payload: JwtPayload,
  ): Promise<UserResponseDto> {
    return this.users.completeOnboarding(payload.sub);
  }

  /** "How did you hear of Loomkeep?", answered once at the end of onboarding. */
  @Post("me/acquisition-source")
  @ApiCreatedResponse({ type: UserResponseDto })
  setAcquisitionSource(
    @CurrentUser() payload: JwtPayload,
    @Body() dto: SetAcquisitionSourceDto,
  ): Promise<UserResponseDto> {
    return this.users.setAcquisitionSource(payload.sub, dto);
  }

  /**
   * Records re-acceptance of the current CGU — the blocking
   * app/+layout.svelte prompt shown when acceptedTermsVersion no longer
   * matches LEGAL_VERSION.
   */
  @Post("me/accept-terms")
  @ApiCreatedResponse({ type: UserResponseDto })
  acceptTerms(@CurrentUser() payload: JwtPayload): Promise<UserResponseDto> {
    return this.users.acceptTerms(payload.sub);
  }

  @Patch("me")
  @ApiOkResponse({ type: UserResponseDto })
  updateMe(
    @CurrentUser() payload: JwtPayload,
    @Body() dto: UpdateUserDto,
  ): Promise<UserResponseDto> {
    return this.users.updateMe(payload.sub, dto);
  }

  @Put("me/home-layout")
  @ApiOkResponse({ type: UserResponseDto })
  setHomeLayout(
    @CurrentUser() payload: JwtPayload,
    @Body() body: HomeLayoutBody,
  ): Promise<UserResponseDto> {
    return this.users.setHomeLayout(payload.sub, body);
  }

  @Delete("me/home-layout")
  @ApiOkResponse({ type: UserResponseDto })
  resetHomeLayout(
    @CurrentUser() payload: JwtPayload,
  ): Promise<UserResponseDto> {
    return this.users.resetHomeLayout(payload.sub);
  }

  @Put("me/home-layout/phone")
  @ApiOkResponse({ type: UserResponseDto })
  setHomePhoneLayout(
    @CurrentUser() payload: JwtPayload,
    @Body() body: HomePhoneLayoutBody,
  ): Promise<UserResponseDto> {
    return this.users.setHomePhoneLayout(payload.sub, body);
  }

  @Delete("me/home-layout/phone")
  @ApiOkResponse({ type: UserResponseDto })
  resetHomePhoneLayout(
    @CurrentUser() payload: JwtPayload,
  ): Promise<UserResponseDto> {
    return this.users.resetHomePhoneLayout(payload.sub);
  }

  /**
   * Requires the current password, since email doubles as the login
   * identifier. Doesn't change the email yet — sends a confirmation code to
   * the new address; see confirmEmailChange().
   */
  // Every call mails a code to the new address.
  @Throttle(SENSITIVE_ACTION_THROTTLE)
  @RequireRecentAuth()
  @HttpCode(HttpStatus.NO_CONTENT)
  @Patch("me/email")
  changeEmail(
    @CurrentUser() payload: JwtPayload,
    @Body() dto: ChangeEmailDto,
  ): Promise<void> {
    return this.users.changeEmail(payload.sub, dto);
  }

  /** Consumes the code sent by changeEmail() and applies the new address. */
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @Patch("me/email/confirm")
  @ApiOkResponse({ type: UserResponseDto })
  confirmEmailChange(
    @CurrentUser() payload: JwtPayload,
    @Body() dto: ConfirmEmailChangeDto,
    @Headers("user-agent") userAgent?: string,
  ): Promise<UserResponseDto> {
    return this.users.confirmEmailChange(payload.sub, dto, userAgent);
  }

  // Same reasoning as changeEmail() above — bcrypt.compare() on every call.
  @Throttle(SENSITIVE_ACTION_THROTTLE)
  @HttpCode(HttpStatus.NO_CONTENT)
  @Patch("me/password")
  changePassword(
    @CurrentUser() payload: JwtPayload,
    @Body() dto: ChangePasswordDto,
    @Headers("user-agent") userAgent?: string,
  ): Promise<void> {
    return this.users.changePassword(payload.sub, dto, userAgent);
  }

  /**
   * Live preview of what deleting the account would do, for the confirmation
   * modal — every category is always present, even at 0 rows, so the summary
   * reads as exhaustive. Mirrors the `onDelete` behaviour in the Prisma schema:
   * most owned rows cascade away, Review/Comment/Report are detached
   * (SetNull) instead since their content is visible to other users.
   */
  @Get("me/deletion-summary")
  @ApiOkResponse({ type: AccountDeletionSummaryResponseDto })
  deletionSummary(
    @CurrentUser() payload: JwtPayload,
  ): Promise<AccountDeletionSummaryResponseDto> {
    return this.deletionSummaries.deletionSummary(payload.sub);
  }

  /** "What Loomkeep knows about me": the account's data and who sees it. */
  @Get("me/data-overview")
  @ApiOkResponse({ type: AccountDataOverviewResponseDto })
  dataOverviewOf(
    @CurrentUser() payload: JwtPayload,
  ): Promise<AccountDataOverviewResponseDto> {
    return this.dataOverview.overview(payload.sub);
  }

  /**
   * Schedules the account's deletion ACCOUNT_DELETION_GRACE_DAYS from now
   * and emails a one-click cancel link; ScheduledDeletionService carries it
   * out then. It wants a confirmation of the last two minutes, not the
   * usual ten. What the deletion itself does: see deletionSummary() above
   * and AccountDeletionService.
   */
  @RequireRecentAuth(DELETE_ACCOUNT_REAUTH_MS)
  @Post("me/deletion")
  @HttpCode(HttpStatus.OK)
  @ApiOkResponse({ type: AccountDeletionScheduleResponseDto })
  scheduleDeletion(
    @CurrentUser() payload: JwtPayload,
    @Body() dto: ScheduleAccountDeletionDto,
  ): Promise<AccountDeletionScheduleResponseDto> {
    return this.scheduledDeletions.schedule(payload.sub, dto.reason);
  }

  @HttpCode(HttpStatus.NO_CONTENT)
  @Delete("me/deletion")
  cancelDeletion(@CurrentUser() payload: JwtPayload): Promise<void> {
    return this.scheduledDeletions.cancel(payload.sub);
  }

  /** Behind the "Annuler la suppression" link of the scheduling email — no login required. */
  @Public()
  @Throttle(SENSITIVE_ACTION_THROTTLE)
  @HttpCode(HttpStatus.NO_CONTENT)
  @Post("deletion/cancel")
  cancelDeletionWithToken(
    @Body() dto: CancelAccountDeletionDto,
  ): Promise<void> {
    return this.scheduledDeletions.cancelWithToken(dto.token);
  }

  /** Live check backing the debounced availability hint in the username form. */
  @Get("me/username-availability")
  @ApiOkResponse({ type: UsernameAvailabilityResponseDto })
  checkUsernameAvailability(
    @CurrentUser() payload: JwtPayload,
    @Query("value") value?: string,
  ): Promise<UsernameAvailabilityResponseDto> {
    return this.users.checkUsernameAvailability(payload.sub, value);
  }

  /** Re-validates uniqueness server-side — the debounced check is a hint, not the source of truth. */
  @Patch("me/username")
  @ApiOkResponse({ type: UserResponseDto })
  updateUsername(
    @CurrentUser() payload: JwtPayload,
    @Body() dto: UpdateUsernameDto,
  ): Promise<UserResponseDto> {
    return this.users.updateUsername(payload.sub, dto);
  }
}
