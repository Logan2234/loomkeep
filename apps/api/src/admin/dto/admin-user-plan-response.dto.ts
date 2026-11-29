import type { Plan } from "@loomkeep/shared/enums";

export class AdminUserPlanResponseDto {
  plan!: Plan;
  expiresAt!: string | null;
}
