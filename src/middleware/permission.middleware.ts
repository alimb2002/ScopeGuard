import type { Request, Response, NextFunction } from "express";
import type { Permission } from "../constants/permissions.js";
import { rolePermissions } from "../constants/role-permissions.js";
import { AppError } from "../utils/app-error.js";

export function requirePermission(permission: Permission) {
  return (req: Request, _res: Response, next: NextFunction) => {
    if (!req.membership) {
      return next(new AppError(403, "Organization membership required"));
    }

    const allowedPermissions =
      rolePermissions[req.membership.role as keyof typeof rolePermissions];

    if (!allowedPermissions.includes(permission)) {
      return next(
        new AppError(403, "You don't have permission to perform this action"),
      );
    }

    return next();
  };
}
