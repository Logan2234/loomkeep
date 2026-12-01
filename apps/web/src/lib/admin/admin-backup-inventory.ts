import type {
  AdminBackupFileDto,
  AdminBackupInventoryDto,
} from "#lib/api/generated/contracts.js";

type LegacyBackupFileDto = Omit<AdminBackupFileDto, "status" | "preRestore">;

export function normalizeAdminBackupInventory(
  response: AdminBackupInventoryDto | LegacyBackupFileDto[],
): AdminBackupInventoryDto {
  return Array.isArray(response)
    ? {
        files: response.map((file) => ({
          ...file,
          status: "AVAILABLE",
          preRestore: false,
        })),
        orphans: [],
      }
    : response;
}
