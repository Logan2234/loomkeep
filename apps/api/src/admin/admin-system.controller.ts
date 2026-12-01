import { ErrorCode } from "@loomkeep/shared/catalog";
import {
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Req,
  StreamableFile,
} from "@nestjs/common";
import {
  ApiBody,
  ApiConsumes,
  ApiOkResponse,
  ApiProduces,
} from "@nestjs/swagger";
import type { FastifyRequest } from "fastify";
import { Readable } from "node:stream";
import { RequireRecentAuth } from "../auth/recent-auth.guard";
import { AppException } from "../common/app.exception";
import { AdminOnly } from "./admin-only.decorator";
import { AdminOverviewService } from "./admin-overview.service";
import { AdminService } from "./admin.service";
import { BackupService } from "./backup.service";
import { AdminBackupInventoryResponseDto } from "./dto/admin-backup-inventory-response.dto";
import { AdminOverviewResponseDto } from "./dto/admin-overview-response.dto";
import { AdminUpdateStatusResponseDto } from "./dto/admin-update-status-response.dto";
import { AdminUpgradeNotesResponseDto } from "./dto/admin-upgrade-notes-response.dto";
import { SchemaGraphResultResponseDto } from "./dto/schema-graph-response.dto";
import { ServiceStatusListResponseDto } from "./dto/service-status-response.dto";
import { UpdateCheckService } from "./update-check.service";

/** Instance-wide system info: backup, dependency health, schema, overview. */
@AdminOnly()
@Controller("admin")
export class AdminSystemController {
  constructor(
    private readonly admin: AdminService,
    private readonly overview: AdminOverviewService,
    private readonly backup: BackupService,
    private readonly updateCheck: UpdateCheckService,
  ) {}

  /** Persisted backup dumps on disk (BACKUP_DIR), most recent first — up to 7, pruned by the daily job. */
  @Get("backup/files")
  @ApiOkResponse({ type: AdminBackupInventoryResponseDto })
  listBackupFiles(): Promise<AdminBackupInventoryResponseDto> {
    return this.backup.listFiles();
  }

  /**
   * One persisted backup (age-encrypted SQL), streamed as a file. The whole
   * instance's data, password hashes included: confirmed like a restore.
   */
  @RequireRecentAuth()
  @Get("backup/files/:id")
  @ApiProduces("application/octet-stream")
  @ApiOkResponse({ schema: { type: "string", format: "binary" } })
  async getBackupFile(@Param("id") id: string): Promise<StreamableFile> {
    const { filename, stream } = await this.backup.openFile(id);
    return new StreamableFile(stream, {
      type: "application/octet-stream",
      disposition: `attachment; filename="${filename}"`,
    });
  }

  @RequireRecentAuth()
  @HttpCode(HttpStatus.NO_CONTENT)
  @Delete("backup/files/:id")
  async deleteBackupFile(@Param("id") id: string): Promise<void> {
    await this.backup.deleteFile(id);
  }

  @RequireRecentAuth()
  @HttpCode(HttpStatus.NO_CONTENT)
  @Delete("backup/orphans/:filename")
  async deleteOrphanBackupFile(
    @Param("filename") filename: string,
  ): Promise<void> {
    await this.backup.deleteOrphanFile(filename);
  }

  /**
   * Replaces the entire instance database with a decrypted dump, sent as the
   * raw request body (`application/sql`, see registerDumpUploadParser) and
   * streamed into psql. The current database is dumped first. The frontend
   * requires a typed confirmation before calling this.
   */
  @RequireRecentAuth()
  @HttpCode(HttpStatus.NO_CONTENT)
  @Post("backup/restore")
  @ApiConsumes("application/sql")
  @ApiBody({ schema: { type: "string", format: "binary" } })
  async restoreBackup(@Req() request: FastifyRequest): Promise<void> {
    if (!(request.body instanceof Readable)) {
      throw new AppException(
        HttpStatus.UNSUPPORTED_MEDIA_TYPE,
        ErrorCode.ValidationFailed,
      );
    }

    await this.backup.restore(request.body);
  }

  /** Health of every external dependency (config presence + live probe). */
  @Get("services")
  @ApiOkResponse({ type: ServiceStatusListResponseDto })
  getServices(): Promise<ServiceStatusListResponseDto> {
    return this.admin.getServicesStatus();
  }

  /** Whether a newer Loomkeep version is published, as of the last daily check. */
  @Get("update")
  @ApiOkResponse({ type: AdminUpdateStatusResponseDto })
  getUpdateStatus(): Promise<AdminUpdateStatusResponseDto> {
    return this.updateCheck.status();
  }

  /** What the CHANGELOG asks before upgrading to the latest version. */
  @Get("update/notes")
  @ApiOkResponse({ type: AdminUpgradeNotesResponseDto })
  getUpgradeNotes(): Promise<AdminUpgradeNotesResponseDto> {
    return this.updateCheck.upgradeNotes();
  }

  /** "Vérifier maintenant": runs the check outside its daily tick. */
  @Post("update/check")
  @HttpCode(HttpStatus.OK)
  @ApiOkResponse({ type: AdminUpdateStatusResponseDto })
  checkForUpdate(): Promise<AdminUpdateStatusResponseDto> {
    return this.updateCheck.check();
  }

  /** Locally-generated architecture diagrams (DB ERD, module graph). */
  @Get("schema")
  @ApiOkResponse({ type: SchemaGraphResultResponseDto })
  getSchema(): Promise<SchemaGraphResultResponseDto> {
    return this.admin.getSchemaGraphs();
  }

  /**
   * The few counters the admin dashboard strip and /admin/communications read.
   * Instance *statistics* live on /admin/stats (AdminStatsController), section
   * by section — this is deliberately not a statistics endpoint.
   */
  @Get("overview")
  @ApiOkResponse({ type: AdminOverviewResponseDto })
  getOverview(): Promise<AdminOverviewResponseDto> {
    return this.overview.getOverview();
  }
}
