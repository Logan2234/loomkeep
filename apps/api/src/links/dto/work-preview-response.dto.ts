export class WorkPreviewResponseDto {
  title!: string;
  year!: number | null;
  /** The synopsis, else who made the work; null when neither is known. */
  description!: string | null;
  imageUrl!: string | null;
  /** Whether the image is a wide backdrop rather than a poster or a cover. */
  wideImage!: boolean;
}
