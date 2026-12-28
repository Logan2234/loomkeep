import type { UserSummaryResponseDto } from "../common/dto/user-summary-response.dto";
import type { PrismaService } from "../prisma/prisma.service";
import { toUserSummaryDto } from "./avatar.util";
import { USER_SUMMARY_SELECT } from "./user.queries";

export async function userSummaryOf(
  prisma: PrismaService,
  userId: string,
): Promise<UserSummaryResponseDto> {
  const user = await prisma.user.findUniqueOrThrow({
    where: { id: userId },
    select: USER_SUMMARY_SELECT,
  });
  return toUserSummaryDto(user);
}

/** {@link userSummaryOf} for many users in one query, by user id. */
export async function userSummariesOf(
  prisma: PrismaService,
  userIds: string[],
): Promise<Map<string, UserSummaryResponseDto>> {
  const users = await prisma.user.findMany({
    where: { id: { in: [...new Set(userIds)] } },
    select: USER_SUMMARY_SELECT,
  });
  return new Map(users.map((user) => [user.id, toUserSummaryDto(user)]));
}
