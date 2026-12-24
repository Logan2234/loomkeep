import { ErrorCode } from "@loomkeep/shared/catalog";
import { HttpStatus } from "@nestjs/common";
import { AppException } from "../common/app.exception";

/** One uploaded file. `name` is null for a payload sent as bare CSV text. */
export interface ImportFile {
  name: string | null;
  text: string;
}

/** The uploaded files, from the web's JSON array or a bare CSV. */
export function readImportFiles(input: string): ImportFile[] {
  if (!input.trimStart().startsWith("[")) return [{ name: null, text: input }];

  let files: unknown;

  try {
    files = JSON.parse(input);
  } catch {
    files = null;
  }

  if (
    !Array.isArray(files) ||
    files.some(
      (file) =>
        typeof file?.name !== "string" || typeof file?.text !== "string",
    )
  ) {
    throw new AppException(
      HttpStatus.BAD_REQUEST,
      ErrorCode.ImportMalformedExport,
    );
  }

  return files as ImportFile[];
}
