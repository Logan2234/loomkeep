import { ErrorCode } from "@loomkeep/shared/catalog";
import { type ListViewerRole } from "@loomkeep/shared/contracts";
import { HttpStatus, Injectable } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import type { List, Prisma } from "@prisma/client";
import { AppException } from "../common/app.exception";
import { isSocialEnabled } from "../instance-settings/social.config";
import { PrismaService } from "../prisma/prisma.service";

/**
 * Who may edit a list: its owner, its members while Social is on, and an admin
 * moderating it.
 */
@Injectable()
export class ListAccessService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
  ) {}

  async ownList(userId: string, id: string): Promise<List> {
    const row = await this.prisma.list.findUnique({ where: { id } });
    if (!row)
      throw new AppException(HttpStatus.NOT_FOUND, ErrorCode.ListNotFound);
    if (row.userId !== userId)
      throw new AppException(HttpStatus.FORBIDDEN, ErrorCode.ListForbidden);
    return row;
  }

  /**
   * The lists `canEdit` lets this user edit, as a query: their own, and the
   * ones they are a member of only while Social is on.
   */
  editableBy(userId: string): Prisma.ListWhereInput {
    return isSocialEnabled(this.config)
      ? { OR: [{ userId }, { members: { some: { userId } } }] }
      : { userId };
  }

  /**
   * Owner, editor, or an admin moderating a reported list. Membership only
   * grants access while Social is on — ListMember rows can only be created
   * through the social-gated add-member endpoint, so this is a defensive
   * check, not an active feature gate.
   */
  async canEdit(
    userId: string,
    id: string,
  ): Promise<{
    row: List;
    role: Extract<ListViewerRole, "OWNER" | "EDITOR" | "MODERATOR">;
  }> {
    const row = await this.prisma.list.findUnique({ where: { id } });
    if (!row)
      throw new AppException(HttpStatus.NOT_FOUND, ErrorCode.ListNotFound);
    if (row.userId === userId) return { row, role: "OWNER" };

    if (isSocialEnabled(this.config)) {
      const member = await this.prisma.listMember.findUnique({
        where: { listId_userId: { listId: id, userId } },
      });
      if (member) return { row, role: "EDITOR" };
    }

    if (await this.isModeratorOf(userId, id)) return { row, role: "MODERATOR" };

    throw new AppException(HttpStatus.FORBIDDEN, ErrorCode.ListForbidden);
  }

  /**
   * Only while a report is pending: an admin gets no standing access to
   * private lists, just enough to fix the one being moderated.
   */
  private async isModeratorOf(
    userId: string,
    listId: string,
  ): Promise<boolean> {
    const [user, report] = await Promise.all([
      this.prisma.user.findUnique({
        where: { id: userId },
        select: { role: true },
      }),
      this.prisma.report.findFirst({
        where: { targetType: "LIST", targetId: listId, status: "PENDING" },
        select: { id: true },
      }),
    ]);
    return user?.role === "ADMIN" && report !== null;
  }
}
