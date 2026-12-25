import { ErrorCode } from "@loomkeep/shared/catalog";
import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Query,
} from "@nestjs/common";
import { ApiOkResponse } from "@nestjs/swagger";
import { AdminOnly } from "../auth/decorators/admin-only.decorator";
import type { JwtPayload } from "../auth/decorators/current-user.decorator";
import { CurrentUser } from "../auth/decorators/current-user.decorator";
import { AppException } from "../common/app.exception";
import { MailTemplatePreviewResponseDto } from "../mail/dto/mail-template-preview-response.dto";
import { MailService } from "../mail/mail.service";
import { MailTemplateListResponseResponseDto } from "./dto/mail-template-list-response.dto";
import { SendTestEmailDto } from "./dto/send-test-email.dto";

/** Transactional email gallery: template listing, preview and test-send. */
@AdminOnly()
@Controller("admin")
export class AdminEmailsController {
  constructor(private readonly mail: MailService) {}

  /** Every template available in the email gallery. */
  @Get("emails")
  @ApiOkResponse({ type: MailTemplateListResponseResponseDto })
  listEmailTemplates(): MailTemplateListResponseResponseDto {
    return {
      templates: this.mail.listTemplates(),
      smtpConfigured: this.mail.isConfigured(),
    };
  }

  /**
   * Renders one template with its sample data — nothing is sent. Query
   * params matching a field key (see `listEmailTemplates`) override that
   * field's default, e.g. `?displayName=A+very+long+name…`.
   */
  @Get("emails/:key/preview")
  @ApiOkResponse({ type: MailTemplatePreviewResponseDto })
  previewEmailTemplate(
    @Param("key") key: string,
    @Query() query: Record<string, string>,
    @CurrentUser() admin: JwtPayload,
  ): MailTemplatePreviewResponseDto {
    const { locale = "fr", ...overrides } = query;
    const preview = this.mail.renderTemplatePreview(
      key,
      locale,
      overrides,
      admin.email,
    );
    if (!preview)
      throw new AppException(
        HttpStatus.NOT_FOUND,
        ErrorCode.AdminEmailTemplateNotFound,
      );
    return preview;
  }

  /** Sends one template, rendered with the same (possibly overridden) sample data as the preview, to a chosen address. */
  @HttpCode(HttpStatus.NO_CONTENT)
  @Post("emails/:key/test")
  async sendTestEmail(
    @Param("key") key: string,
    @Body() dto: SendTestEmailDto,
  ): Promise<void> {
    if (!this.mail.isConfigured()) {
      throw new AppException(
        HttpStatus.SERVICE_UNAVAILABLE,
        ErrorCode.AdminSmtpNotConfigured,
      );
    }

    const sent = await this.mail.sendTemplateTest(
      key,
      { email: dto.to, locale: dto.locale },
      dto.values,
    );
    if (!sent)
      throw new AppException(
        HttpStatus.NOT_FOUND,
        ErrorCode.AdminEmailTemplateNotFound,
      );
  }
}
