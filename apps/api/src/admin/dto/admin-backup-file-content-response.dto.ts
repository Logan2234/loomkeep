/**
 * Age-encrypted, ASCII-armored content of one persisted backup, for
 * download — never plain SQL. Decrypt locally with
 * `age -d -o dump.sql <file>` before restoring.
 */
export class AdminBackupFileContentResponseDto {
  filename!: string;
  content!: string;
}
