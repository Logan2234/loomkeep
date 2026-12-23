/** Rendered preview of one template (with sample data, possibly overridden), never sent. */
export class MailTemplatePreviewResponseDto {
  subject!: string;
  html!: string;
  text!: string;
}
