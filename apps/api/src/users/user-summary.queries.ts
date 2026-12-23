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
