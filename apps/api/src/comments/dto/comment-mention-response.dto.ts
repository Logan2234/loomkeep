/** A person deliberately selected from a discussion's mention picker. */
export class CommentMentionResponseDto {
  id!: string;
  username!: string;

  /** Character offset of the explicit @reference in the comment text. */
  start!: number;
}
