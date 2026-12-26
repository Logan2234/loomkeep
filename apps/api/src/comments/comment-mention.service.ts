import { ProfileAccess, type WorkTargetType } from "@loomkeep/shared/enums";
import { Injectable } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import { BlockService } from "../social/block.service";
import { toUserSummaryDto } from "../users/avatar.util";
import { USER_SUMMARY_SELECT } from "../users/user.queries";
import type { CommentMentionBody } from "./dto/comment-mention.dto";

/**
 * The members a comment may mention, and the mentions it really carries.
 */
@Injectable()
export class CommentMentionService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly blocks: BlockService,
  ) {}

  /**
   * People who most recently spoke in a thread, for the mention picker. This
   * is intentionally scoped to the thread: mentions stay conversational and
   * never turn into a global people search.
   */
  async participants(
    viewerId: string,
    targetType: WorkTargetType,
    targetId: string,
    query?: string,
  ) {
    const username = query?.trim().toLowerCase();
    const rows = await this.prisma.comment.findMany({
      where: {
        targetType,
        targetId,
        deletedAt: null,
        authorId: { not: null },
        author: {
          is: {
            profileAccess: { not: ProfileAccess.GHOST },
            ...(username
              ? { username: { contains: username, mode: "insensitive" } }
              : {}),
          },
        },
      },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      distinct: ["authorId"],
      // Collect a few extra rows before block filtering, so a blocked recent
      // author does not leave an otherwise busy conversation empty.
      take: 20,
      select: {
        authorId: true,
        author: { select: USER_SUMMARY_SELECT },
      },
    });
    const authors = rows.flatMap(({ author }) =>
      author && author.id !== viewerId ? [author] : [],
    );
    const blockedIds = await this.blocks.blockedEitherWayIds(
      viewerId,
      authors.map((author) => author.id),
    );

    return authors
      .filter((author) => !blockedIds.has(author.id))
      .slice(0, 5)
      .map(toUserSummaryDto);
  }

  /**
   * Mentions are deliberate picker choices, not a parser for arbitrary text.
   * A recipient must still be a visible discussion participant when the
   * comment is submitted, which also neutralizes stale picker results.
   */
  async resolveMentions(
    authorId: string,
    targetType: WorkTargetType,
    targetId: string,
    text: string,
    requestedMentions?: CommentMentionBody[],
  ): Promise<CommentMentionBody[]> {
    const requested = (requestedMentions ?? [])
      .slice(0, 5)
      .filter(
        (mention, index, all) =>
          mention.userId !== authorId &&
          all.findIndex((candidate) => candidate.start === mention.start) ===
            index,
      );
    if (requested.length === 0) return [];
    const ids = [...new Set(requested.map((mention) => mention.userId))];

    const candidates = await this.prisma.comment.findMany({
      where: {
        targetType,
        targetId,
        deletedAt: null,
        authorId: { in: ids },
      },
      distinct: ["authorId"],
      select: { authorId: true, author: { select: USER_SUMMARY_SELECT } },
    });
    const byId = new Map(
      candidates
        .filter(
          (
            candidate,
          ): candidate is typeof candidate & {
            authorId: string;
            author: NonNullable<typeof candidate.author>;
          } => !!candidate.authorId && !!candidate.author,
        )
        .map((candidate) => [candidate.authorId, candidate.author]),
    );
    const blockedIds = await this.blocks.blockedEitherWayIds(authorId, [
      ...byId.keys(),
    ]);

    return requested.filter((mention) => {
      const user = byId.get(mention.userId);
      return (
        !!user &&
        user.profileAccess !== ProfileAccess.GHOST &&
        !blockedIds.has(user.id) &&
        this.textContainsMentionAt(text, user.username, mention.start)
      );
    });
  }

  private textContainsMentionAt(
    text: string,
    username: string,
    start: number,
  ): boolean {
    const token = `@${username}`;

    if (
      text.slice(start, start + token.length).toLowerCase() !==
      token.toLowerCase()
    ) {
      return false;
    }

    const before = start === 0 ? "" : text[start - 1];
    const after = text[start + token.length] ?? "";
    return !/[\w.@]/.test(before) && !/\w/.test(after);
  }
}
