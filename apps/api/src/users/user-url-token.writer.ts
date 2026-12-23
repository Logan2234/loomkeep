import { randomToken } from "../common/crypto.util";
import type { PrismaService } from "../prisma/prisma.service";

/** The secrets of UserUrlToken, one per public URL that can't send a header. */
export type UserUrlTokenKind =
  | "calendarToken"
  | "activityFeedToken"
  | "arrToken"
  | "newsletterUnsubscribeToken";

type FeedTokenKind = Exclude<UserUrlTokenKind, "newsletterUnsubscribeToken">;

/**
 * Stores `token` as the user's secret of that kind, replacing the previous
 * one (which stops working). The one write to UserUrlToken: the feeds of
 * ee/ and the newsletter each own a column, the users module the table.
 */
export async function saveUserUrlToken(
  prisma: PrismaService,
  userId: string,
  kind: UserUrlTokenKind,
  token: string,
): Promise<void> {
  await prisma.userUrlToken.upsert({
    where: { userId },
    create: { userId, [kind]: token },
    update: { [kind]: token },
  });
}

/** The token of one of the user's private feeds, created on the first call. */
export async function getOrCreateFeedToken(
  prisma: PrismaService,
  userId: string,
  kind: FeedTokenKind,
): Promise<string> {
  const row = await prisma.userUrlToken.findUnique({ where: { userId } });
  return row?.[kind] ?? renewFeedToken(prisma, userId, kind);
}

/** A new token for one of the user's private feeds: the shared links stop. */
export async function renewFeedToken(
  prisma: PrismaService,
  userId: string,
  kind: FeedTokenKind,
): Promise<string> {
  const token = randomToken(24, "base64url");
  await saveUserUrlToken(prisma, userId, kind, token);
  return token;
}
