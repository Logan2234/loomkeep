import type { PrismaService } from "../prisma/prisma.service";
import {
  resolveWorkSummaries,
  type WorkTargetRef,
} from "../work/work-summary.queries";
import type { ReviewTargetSummaryResponseDto } from "./dto/review-target-summary-response.dto";

/** The targets of reviews or list items as the API answers them, by `targetKey`. */
export async function resolveTargetSummaries(
  prisma: PrismaService,
  targets: WorkTargetRef[],
): Promise<Map<string, ReviewTargetSummaryResponseDto>> {
  const summaries = await resolveWorkSummaries(prisma, targets);
  return new Map(
    [...summaries].map(([key, { kind: _kind, work: _work, ...summary }]) => [
      key,
      summary,
    ]),
  );
}
