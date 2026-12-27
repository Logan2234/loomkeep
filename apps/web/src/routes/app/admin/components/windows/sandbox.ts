import { API_URL } from "#lib/api/core.js";

/** What a window reads, by path. */
export type Answers = [path: RegExp, body: unknown][];

/** The app around the catalog goes on: its session, its bell. */
const APP_REQUESTS = /^\/(auth\/refresh|notifications)/;

/**
 * Answers a window's reads from its example and refuses every change: closing
 * the account from its example must not close the account. Returns the undo.
 */
export function openSandbox(
  answers: Answers,
  onRefused: () => void = () => {},
): () => void {
  const real = globalThis.fetch;

  const sandboxed: typeof fetch = async (input, init) => {
    const request = input instanceof Request ? input : null;
    const { href } = new URL(request?.url ?? String(input), location.href);
    const path = href.startsWith(API_URL)
      ? href.slice(API_URL.length).split("?")[0]
      : null;
    if (path === null || APP_REQUESTS.test(path)) return real(input, init);

    if ((init?.method ?? request?.method ?? "GET") !== "GET") {
      onRefused();
      return Response.json({}, { status: 400 });
    }

    const answer = answers.find(([pattern]) => pattern.test(path));
    return answer ? Response.json(answer[1]) : real(input, init);
  };

  globalThis.fetch = sandboxed;

  return () => {
    if (globalThis.fetch === sandboxed) globalThis.fetch = real;
  };
}
