import { m } from "#lib/paraglide/messages.js";
import type { AvailableImportSourceDescriptor } from "#lib/types/import-descriptor.js";

/**
 * Reads an uploaded export as text.
 *
 * `encoding: "auto"` decodes as UTF-8 and falls back to Windows-1252: IMDb's
 * exports are reported as both depending on the year, so the file itself has to
 * decide rather than the descriptor guessing. Strict mode is what makes the
 * fallback detectable — a Windows-1252 accent is invalid UTF-8.
 */
export async function readImportFile(
  file: Pick<File, "arrayBuffer" | "text">,
  encoding?: string,
): Promise<string> {
  if (!encoding) return file.text();

  const bytes = await file.arrayBuffer();

  if (encoding === "auto") {
    try {
      return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
    } catch {
      return new TextDecoder("windows-1252").decode(bytes);
    }
  }

  return new TextDecoder(encoding).decode(bytes);
}

function readBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();

    reader.onload = () => {
      const result = reader.result as string;
      const comma = result.indexOf(",");
      resolve(comma === -1 ? result : result.slice(comma + 1));
    };

    reader.onerror = () => reject(reader.error ?? new Error("read error"));
    reader.readAsDataURL(file);
  });
}

/** What an export's files give the API, or why they can't be used. */
export type ImportInput = { value: string; name: string } | { error: string };

/** The payload of the files picked: CSV text, a base64 ZIP, or several files. */
export async function readImportInput(
  files: File[],
  input: AvailableImportSourceDescriptor["input"],
): Promise<ImportInput> {
  if (input.multiple) {
    const read = await Promise.all(
      files.map(async (file) => ({
        name: file.name,
        text: await readImportFile(file, input.textEncoding),
      })),
    );
    return {
      value: JSON.stringify(read),
      name: files.map((file) => file.name).join(", "),
    };
  }

  const [file] = files;

  if (input.type === "zip" || input.orZip) {
    if (!file.name.toLowerCase().endsWith(".zip")) {
      return { error: m.import_zip_required() };
    }

    const base64 = await readBase64(file);
    // A real ZIP starts with PK\x03\x04 → base64 "UEsD".
    return base64.startsWith("UEsD")
      ? { value: base64, name: file.name }
      : { error: m.import_zip_invalid() };
  }

  return {
    value: await readImportFile(file, input.textEncoding),
    name: file.name,
  };
}
