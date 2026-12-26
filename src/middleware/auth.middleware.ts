import type { Request, Response, NextFunction } from "express";
import { jwtVerify } from "jose";
import "dotenv/config";
import prisma from "../lib/prisma.js";
import { AppError } from "../utils/app-error.js";

const jwtSecret = process.env.JWT_SECRET;

if (!jwtSecret) {
  throw new Error("JWT_SECRET is not defined");
}

const secret = new TextEncoder().encode(jwtSecret);

export async function authenticate(
  req: Request,
  _res: Response,
  next: NextFunction,
) {
  const authHeader = req.headers.authorization;

  if (!authHeader?.startsWith("Bearer ")) {
    return next(new AppError(401, "Authentication required"));
  }

  const token = authHeader.slice(7);

  let payload;

  try {
    const result = await jwtVerify(token, secret);
    payload = result.payload;
  } catch {
    return next(new AppError(401, "Invalid or expired token"));
  }

  if (typeof payload.sub !== "string") {
    return next(new AppError(401, "Invalid or expired token"));
  }

  req.userId = payload.sub;

  try {
    const user = await prisma.user.findUnique({
      where: {
        id: payload.sub,
      },
      select: {
        id: true,
        name: true,
        email: true,
        memberships: {
          where: {
            organization: {
              deletedAt: null,
            },
          },
          select: {
            id: true,
            role: true,
            organization: {
              select: {
                id: true,
                name: true,
              },
            },
          },
        },
      },
    });

    if (!user) {
      return next(new AppError(401, "User no longer exists"));
    }

    req.user = user;

    return next();
  } catch (error) {
    return next(error);
  }
}
