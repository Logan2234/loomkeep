import { ErrorCode } from "@loomkeep/shared/catalog";
import { HttpStatus } from "@nestjs/common";
import type { FastifyInstance } from "fastify";
import { AppException } from "../common/app.exception";

const RESTORE_ROUTE = "/api/admin/backup/restore";

/**
 * Hands the restore route its body as the raw stream, unread: a dump can
 * outgrow any body limit, and is piped into psql as it arrives instead of
 * being held in memory. Only that route accepts `application/sql`.
 */
export function registerDumpUploadParser(app: FastifyInstance): void {
  app.addContentTypeParser("application/sql", (request, payload, done) => {
    if (request.url.split("?")[0] !== RESTORE_ROUTE) {
      done(
        new AppException(
          HttpStatus.UNSUPPORTED_MEDIA_TYPE,
          ErrorCode.ValidationFailed,
          undefined,
          "Unsupported upload endpoint",
        ),
      );
      return;
    }

    done(null, payload);
  });
}
