/**
 * `/app` renders nothing on the server (ssr = false): every path under it
 * gets the same page, which boots the SPA. Kept by the worker, it lets an
 * installed app opened without network reach its own "API unreachable"
 * screen instead of the browser's error page.
 */
export const APP_SHELL_URL = "/app";

/** Versioned with the build, like the immutable assets the shell loads. */
export const SHELL_CACHE_PREFIX = "app-shell-";

export function isAppNavigation(
  request: Pick<Request, "mode" | "method" | "url">,
): boolean {
  if (request.mode !== "navigate" || request.method !== "GET") return false;
  const { pathname } = new URL(request.url);
  return pathname === APP_SHELL_URL || pathname.startsWith(`${APP_SHELL_URL}/`);
}

/** The network first; the kept shell only when it fails. */
export async function navigateOrShell(
  request: Request,
  fetchPage: (request: Request) => Promise<Response>,
  cache: Pick<Cache, "match">,
): Promise<Response> {
  try {
    return await fetchPage(request);
  } catch (error) {
    // The server varies the page on Accept-Language and Cookie; any copy
    // boots the SPA, which picks the language itself.
    const shell = await cache.match(APP_SHELL_URL, { ignoreVary: true });
    if (shell) return shell;
    throw error;
  }
}

export async function storeShell(
  fetchShell: (url: string) => Promise<Response>,
  cache: Pick<Cache, "put">,
): Promise<void> {
  const response = await fetchShell(APP_SHELL_URL);
  // Browsers refuse a redirected response for a navigation.
  if (response.ok && !response.redirected) {
    await cache.put(APP_SHELL_URL, response);
  }
}
