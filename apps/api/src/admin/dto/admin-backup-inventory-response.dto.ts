import { AdminBackupFileResponseDto } from "./admin-backup-file-response.dto";

export class AdminOrphanBackupFileResponseDto {
  filename!: string;
  sizeBytes!: number;
  createdAt!: string;
}

export class AdminBackupInventoryResponseDto {
  files!: AdminBackupFileResponseDto[];
  orphans!: AdminOrphanBackupFileResponseDto[];
}
