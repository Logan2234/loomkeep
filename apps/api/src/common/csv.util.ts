import { ErrorCode } from "@loomkeep/shared/catalog";
import { HttpStatus } from "@nestjs/common";
import { AppException } from "./app.exception";

/**
 * The most cells one CSV file may hold. The zip reader bounds bytes, not
 * what parsing makes of them: 64 MB of one-character rows is tens of millions
 * of arrays and strings, gigabytes of heap and seconds of a blocked event
 * loop. Generous for a real export (a large TV Time history is a few hundred
 * thousand cells); an export reads a fixed handful of files, so the bound
 * per import is a few times this.
 */
export const MAX_CSV_CELLS = 2_000_000;

// RFC 4180 CSV serialization: quotes any field containing a comma, quote or
// newline, doubling embedded quotes. Rows are joined with CRLF per the spec.
export function toCsv(rows: (string | number | null)[][]): string {
  return rows.map((row) => row.map(csvField).join(",")).join("\r\n");
}

function csvField(value: string | number | null): string {
  const s = value === null || value === undefined ? "" : String(value);
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/**
 * Minimal RFC-4180 CSV parser. The TV Time export is well-formed (quoted
 * fields wrap embedded commas/newlines), so a standard parser is enough and we
 * avoid a runtime dependency (see project CLAUDE.md: "prefer no new deps").
 */

/** Parse CSV text into records keyed by the header row. */
export function parseCsv(
  text: string,
  delimiter = ",",
): Record<string, string>[] {
  const rows = parseCsvRows(text, delimiter);
  if (rows.length === 0) return [];

  const header = rows[0];
  const records: Record<string, string>[] = [];

  for (let i = 1; i < rows.length; i++) {
    const row = rows[i];
    // Skip the trailing empty row a final newline produces.
    if (row.length === 1 && row[0] === "") continue;

    const record: Record<string, string> = {};

    for (let c = 0; c < header.length; c++) {
      record[header[c]] = row[c] ?? "";
    }

    records.push(record);
  }

  return records;
}

/** Split CSV text into rows of raw string cells, honouring quoted fields. */
export function parseCsvRows(text: string, delimiter = ","): string[][] {
  // Excel saves CSV with a byte-order mark, which would otherwise stick to
  // the first header and make that whole column unreadable.
  if (text.charCodeAt(0) === 0xfeff) text = text.slice(1);
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let inQuotes = false;
  let cells = 0;

  const pushField = () => {
    if (++cells > MAX_CSV_CELLS) {
      throw new AppException(
        HttpStatus.PAYLOAD_TOO_LARGE,
        ErrorCode.ImportExportTooLarge,
        { maxCells: MAX_CSV_CELLS },
      );
    }

    row.push(field);
  };

  for (let i = 0; i < text.length; i++) {
    const char = text[i];

    if (inQuotes) {
      if (char === '"') {
        if (text[i + 1] === '"') {
          field += '"'; // Escaped quote.
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += char;
      }

      continue;
    }

    if (char === '"') {
      inQuotes = true;
    } else if (char === delimiter) {
      pushField();
      field = "";
    } else if (char === "\n" || char === "\r") {
      // Consume \r\n as a single break.
      if (char === "\r" && text[i + 1] === "\n") i++;
      pushField();
      rows.push(row);
      row = [];
      field = "";
    } else {
      field += char;
    }
  }

  // Flush the last field/row when the file has no trailing newline.
  if (field !== "" || row.length > 0) {
    pushField();
    rows.push(row);
  }

  return rows;
}
