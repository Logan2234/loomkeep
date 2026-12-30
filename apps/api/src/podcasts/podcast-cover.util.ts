import { parseWorkPath } from "@loomkeep/shared/rules";
import { publicApiUrl } from "../common/public-api-url.util";
import { readToken, signToken } from "../common/signed-token.util";

/** Where PodcastCoverController answers, under the API's base. */
export const PODCAST_COVER_PATH = "podcast-covers";

/**
 * A podcast's cover as this instance serves it, from the address its feed
 * gives: each feed hosts its own, which would otherwise see the address of
 * everyone looking at it. Signed, so that nobody can have the instance fetch
 * an address of their own.
 */
export const podcastCoverUrl = (feedUrl: string | null): string | null =>
  feedUrl &&
  `${publicApiUrl()}/${PODCAST_COVER_PATH}?t=${signToken({ u: feedUrl }, "podcast-cover")}`;

/** The feed's address in a token of {@link podcastCoverUrl}; null when it isn't one. */
export const readPodcastCoverToken = (token: string): string | null =>
  readToken<{ u: string }>(token, "podcast-cover")?.u ?? null;

/**
 * The image of a card saved with a message or an activity: a podcast's is
 * addressed anew. It was saved as its feed gave it, or as served at the time,
 * from an address the instance may have left since.
 */
export function savedCoverUrl(card: {
  href: string | null;
  imageUrl: string | null;
}): string | null {
  const { href, imageUrl } = card;
  if (!href || !imageUrl || parseWorkPath(href)?.domain !== "PODCASTS")
    return imageUrl;

  const [, token] = imageUrl.split(`/${PODCAST_COVER_PATH}?t=`);
  return podcastCoverUrl(token ? readPodcastCoverToken(token) : imageUrl);
}
