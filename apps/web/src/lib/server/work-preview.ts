import type { LinkPreview } from "#lib/shell/link-preview.js";
import * as privateEnv from "$app/env/private";
import * as env from "$app/env/public";
import { parseWorkPath } from "@loomkeep/shared/rules";
import type { WorkPreviewDto } from "../api/generated/contracts.js";

const DESCRIPTION_LENGTH = 200;
// The page waits for the answer: a slow API costs the preview, not the visit.
const TIMEOUT_MS = 1500;

function excerpt(text: string): string {
  const flat = text.replace(/\s+/g, " ").trim();
  if (flat.length <= DESCRIPTION_LENGTH) return flat;

  const cut = flat.slice(0, DESCRIPTION_LENGTH);
  return `${cut.slice(0, cut.lastIndexOf(" "))}…`;
}

/** `fallback` made into the work's own card, when `url` is a work the API knows. */
export async function workPreview(
  url: URL,
  fallback: LinkPreview,
): Promise<LinkPreview> {
  if (env.PUBLIC_SEARCH_INDEXING !== "true" || !parseWorkPath(url.pathname))
    return fallback;

  const api =
    privateEnv.API_INTERNAL_URL ??
    env.PUBLIC_API_URL ??
    "http://localhost:3000/api";

  try {
    const response = await fetch(
      `${api}/links/preview?path=${encodeURIComponent(url.pathname)}`,
      { signal: AbortSignal.timeout(TIMEOUT_MS) },
    );
    if (!response.ok) return fallback;

    const work = (await response.json()) as WorkPreviewDto;
    const name = work.year ? `${work.title} (${work.year})` : work.title;

    return {
      ...fallback,
      title: `${name} · Loomkeep`,
      description: work.description
        ? excerpt(work.description)
        : fallback.description,
      ...(work.imageUrl && {
        image: work.imageUrl,
        // A poster in a large card would be cropped to its middle.
        largeImage: work.wideImage,
      }),
    };
  } catch {
    return fallback;
  }
}
