import type { SystemRole } from "@enc/contracts";
import { SetMetadata } from "@nestjs/common";

export const ROLES_KEY = "roles";

export const Roles = (...roles: SystemRole[]) => SetMetadata(ROLES_KEY, roles);
