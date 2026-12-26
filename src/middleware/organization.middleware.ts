import type { Request, Response, NextFunction } from "express";
import prisma from "../lib/prisma.js";
import { AppError } from "../utils/app-error.js";

export async function requireOrganizationMembership(
  req: Request,
  _res: Response,
  next: NextFunction,
) {
  try {
    if (!req.user) {
      throw new AppError(401, "Authentication required");
    }

    const organizationId = req.params.organizationId;

    if (typeof organizationId !== "string") {
      throw new AppError(400, "Invalid organization ID");
    }

    const membership = await prisma.membership.findUnique({
      where: {
        userId_organizationId: {
          userId: req.user.id,
          organizationId,
        },
      },
      select: {
        id: true,
        userId: true,
        organizationId: true,
        role: true,
        joinedAt: true,
        organization: {
          select: {
            id: true,
            name: true,
            deletedAt: true,
          },
        },
      },
    });

    if (!membership || membership.organization.deletedAt !== null) {
      throw new AppError(403, "You don't have access to this organization");
    }

    req.membership = membership;

    return next();
  } catch (error) {
    return next(error);
  }
}
