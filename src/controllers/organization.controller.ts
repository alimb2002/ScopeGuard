import type { Request, Response, NextFunction } from "express";
import { z } from "zod";
import prisma from "../lib/prisma.js";
import { AppError } from "../utils/app-error.js";

const createOrganizationSchema = z.object({
  name: z.string().trim().min(2).max(100),
});

/**
 * Create organization
 */
export async function createOrganization(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const result = createOrganizationSchema.safeParse(req.body);

    if (!result.success) {
      throw new AppError(
        400,
        "Invalid organization data",
        result.error.flatten().fieldErrors,
      );
    }

    if (!req.user) {
      throw new AppError(401, "Authentication required");
    }

    const userId = req.user.id;

    const organization = await prisma.$transaction(async (tx) => {
      const newOrganization = await tx.organization.create({
        data: {
          name: result.data.name,
        },
      });

      await tx.membership.create({
        data: {
          userId,
          organizationId: newOrganization.id,
          role: "OWNER",
        },
      });

      return newOrganization;
    });

    return res.status(201).json({
      message: "Organization created successfully",
      organization,
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * Get organizations belonging to the authenticated user
 */
export async function getOrganizations(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    if (!req.user) {
      throw new AppError(401, "Authentication required");
    }

    const memberships = await prisma.membership.findMany({
      where: {
        userId: req.user.id,
        organization: {
          is: {
            deletedAt: null,
          },
        },
      },
      select: {
        id: true,
        role: true,
        joinedAt: true,
        organization: {
          select: {
            id: true,
            name: true,
            createdAt: true,
          },
        },
      },
    });

    return res.status(200).json({
      organizations: memberships,
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * Temporary organization access test handler
 */
export async function checkOrganizationAccess(req: Request, res: Response) {
  return res.status(200).json({
    message: "Organization access granted",
    membership: req.membership,
  });
}

/**
 * Temporary organization permission test handler
 */
export async function testOrganizationPermission(_req: Request, res: Response) {
  return res.status(200).json({
    message: "You have permission to create projects",
  });
}
