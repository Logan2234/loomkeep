import { isNativeFileShareAvailable, shareFile } from "../native/share";

/**
 * Triggers a browser download for in-memory content, without a server
 * round-trip — through the share sheet in the Android app.
 */
export function downloadBlob(
  content: string | Blob,
  mimeType: string,
  filename: string,
): void {
  if (isNativeFileShareAvailable()) {
    if (typeof content === "string") void shareFile(content, filename);
    else void content.text().then((text) => shareFile(text, filename));
    return;
  }

  const blob =
    typeof content === "string"
      ? new Blob([content], { type: mimeType })
      : content;
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

/** Keeps the UTC date used by existing export filenames. */
export function datedFilename(
  stem: string,
  extension: string,
  date = new Date(),
): string {
  return `${stem}-${date.toISOString().slice(0, 10)}.${extension}`;
}
