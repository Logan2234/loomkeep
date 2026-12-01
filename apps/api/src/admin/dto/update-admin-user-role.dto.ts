import type { Role } from "@loomkeep/shared/enums";
import { Role as RoleValues } from "@loomkeep/shared/enums";
import { IsIn } from "class-validator";

export class UpdateAdminUserRoleDto {
  @IsIn(Object.values(RoleValues))
  role!: Role;
}
