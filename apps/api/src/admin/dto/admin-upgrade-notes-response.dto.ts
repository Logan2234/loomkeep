/** What one version asks of a self-hoster before upgrading to it. */
export class AdminUpgradeNoteResponseDto {
  version!: string;

  /** Its CHANGELOG bullets, in English, Markdown kept (`code`, **bold**). */
  items!: string[];
}

/**
 * The CHANGELOG's "Breaking changes" and "Before upgrading" bullets of every
 * version after the running one, up to the latest, oldest first.
 */
export class AdminUpgradeNotesResponseDto {
  versions!: AdminUpgradeNoteResponseDto[];
}
