export class NewsletterSendResponseDto {
  id!: string;
  quackbackChangelogId!: string;
  title!: string;
  /** Members the email reached. */
  recipientCount!: number;
  /** Members it couldn't be sent to. */
  failedCount!: number;
  /** Stopped early: the mail server failed too many sends in a row. */
  interrupted!: boolean;
  sentAt!: string;
}
