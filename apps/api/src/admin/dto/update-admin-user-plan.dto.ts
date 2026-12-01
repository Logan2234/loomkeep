import type { Plan } from "@loomkeep/shared/enums";
import { Plan as PlanValues } from "@loomkeep/shared/enums";
import { IsIn, IsISO8601, IsOptional } from "class-validator";

export class UpdateAdminUserPlanDto {
  @IsIn(Object.values(PlanValues))
  plan!: Plan;

  /** ISO date-time a PREMIUM grant ends at; omitted or null for no end. Ignored for FREE. */
  @IsOptional()
  @IsISO8601()
  expiresAt?: string | null;
}
