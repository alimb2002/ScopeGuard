import type { Role } from "../generated/prisma/client.js";
import { permissions, type Permission } from "./permissions.js";

export const rolePermissions: Record<Role, Permission[]> = {
  OWNER: Object.values(permissions),

  MANAGER: [
    permissions.PROJECT_READ,
    permissions.PROJECT_CREATE,
    permissions.PROJECT_UPDATE,
    permissions.MEMBER_READ,
    permissions.MEMBER_INVITE,
    permissions.PROJECT_ASSIGN,
  ],

  DEVELOPER: [permissions.PROJECT_READ],

  CLIENT: [permissions.PROJECT_READ],
};
