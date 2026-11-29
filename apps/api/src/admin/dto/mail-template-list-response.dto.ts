export class MailTemplateFieldResponseDto {
  key!: string;
  label!: string;
  default!: string;

  /** Renders as a `<textarea>` in the admin gallery instead of a single-line input. */
  multiline?: boolean;
}

export class MailTemplateInfoResponseDto {
  key!: string;
  label!: string;
  fields!: MailTemplateFieldResponseDto[];
}

export class MailTemplateListResponseResponseDto {
  templates!: MailTemplateInfoResponseDto[];

  /** Whether SMTP is configured — test-send is disabled otherwise. */
  smtpConfigured!: boolean;
}
