import type { Request, Response, NextFunction } from "express";
import prisma from "../lib/prisma.js";
import { AppError } from "../utils/app-error.js";
import {
  createProject as createProjectService,
  assignProjectMember,
  removeProjectMember,
  getProjectById,
  updateProject,
  deleteProject,
  getProjects as getProjectsService,
} from "../services/project.service.js";
import {
  assignProjectMemberSchema,
  createProjectSchema,
  updateProjectSchema,
} from "../schemas/project.schema.js";

/**
 * create project
 * @param req
 * @param res
 * @param next
 * @returns
 */
export async function createProject(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const result = createProjectSchema.safeParse(req.body);

    if (!result.success) {
      throw new AppError(
        400,
        "Invalid project data",
        result.error.flatten().fieldErrors,
      );
    }

    if (!req.membership) {
      throw new AppError(403, "Organization membership required");
    }

    const project = await createProjectService({
      organizationId: req.membership.organizationId,
      ...result.data,
    });

    return res.status(201).json({
      message: "Project created successfully",
      project,
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * get projects
 * @param req
 * @param res
 * @param next
 * @returns
 */
export async function getProjects(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    if (!req.membership) {
      throw new AppError(403, "Organization membership required");
    }

    const page = Number(req.query.page ?? 1);
    const limit = Number(req.query.limit ?? 10);

    if (
      !Number.isInteger(page) ||
      page < 1 ||
      !Number.isInteger(limit) ||
      limit < 1 ||
      limit > 100
    ) {
      throw new AppError(400, "Invalid pagination parameters");
    }

    const { role, organizationId, id: membershipId } = req.membership;

    const result = await getProjectsService({
      organizationId,
      membershipId,
      role,
      page,
      limit,
    });

    return res.status(200).json(result);
  } catch (error) {
    return next(error);
  }
}

/**
 * assign project member
 * @param req
 * @param res
 * @param next
 * @returns
 */
export async function assignProjectMemberController(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const result = assignProjectMemberSchema.safeParse(req.body);

    if (!result.success) {
      throw new AppError(
        400,
        "Invalid assignment data",
        result.error.flatten().fieldErrors,
      );
    }

    if (!req.membership) {
      throw new AppError(403, "Organization membership required");
    }

    const projectId = req.params.projectId;

    if (typeof projectId !== "string") {
      throw new AppError(400, "Invalid project ID");
    }

    const assignmentResult = await assignProjectMember({
      organizationId: req.membership.organizationId,
      projectId,
      membershipId: result.data.membershipId,
    });

    if (!assignmentResult.success) {
      if (assignmentResult.reason === "PROJECT_NOT_FOUND") {
        throw new AppError(404, "Project not found");
      }

      if (assignmentResult.reason === "MEMBERSHIP_NOT_FOUND") {
        throw new AppError(404, "Membership not found in this organization");
      }
    }

    if (assignmentResult.reason === "ALREADY_ASSIGNED") {
      throw new AppError(409, "This member is already assigned to the project");
    }

    return res.status(201).json({
      message: "Member assigned to project successfully",
      assignment: assignmentResult.assignment,
    });
  } catch (error) {
    return next(error);
  }
}

export async function removeProjectMemberController(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    if (!req.membership) {
      throw new AppError(403, "Organization membership required");
    }

    const { projectId, membershipId } = req.params;

    if (typeof projectId !== "string" || typeof membershipId !== "string") {
      throw new AppError(400, "Invalid project or membership ID");
    }

    const result = await removeProjectMember({
      organizationId: req.membership.organizationId,
      projectId,
      membershipId,
    });

    if (!result.success) {
      switch (result.reason) {
        case "PROJECT_NOT_FOUND":
          throw new AppError(404, "Project not found");

        case "MEMBERSHIP_NOT_FOUND":
          throw new AppError(404, "Membership not found in this organization");

        case "ASSIGNMENT_NOT_FOUND":
          throw new AppError(404, "Project assignment not found");
      }
    }

    return res.status(200).json({
      message: "Member removed from project successfully",
    });
  } catch (error) {
    return next(error);
  }
}

export async function getProjectByIdController(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    if (!req.membership) {
      throw new AppError(403, "Organization membership required");
    }

    const projectId = req.params.projectId;

    if (typeof projectId !== "string") {
      throw new AppError(400, "Invalid project ID");
    }

    const project = await getProjectById({
      organizationId: req.membership.organizationId,
      projectId,
      membershipId: req.membership.id,
      role: req.membership.role,
    });

    if (!project) {
      throw new AppError(404, "Project not found");
    }

    return res.status(200).json({
      project,
    });
  } catch (error) {
    return next(error);
  }
}

export async function updateProjectController(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    if (!req.membership) {
      throw new AppError(403, "Organization membership required");
    }

    const result = updateProjectSchema.safeParse(req.body);

    if (!result.success) {
      throw new AppError(
        400,
        "Invalid project data",
        result.error.flatten().fieldErrors,
      );
    }

    const projectId = req.params.projectId;

    if (typeof projectId !== "string") {
      throw new AppError(400, "Invalid project ID");
    }

    const updateResult = await updateProject({
      organizationId: req.membership.organizationId,
      projectId,
      data: result.data,
    });

    if (!updateResult.success) {
      if (updateResult.reason === "PROJECT_NOT_FOUND") {
        throw new AppError(404, "Project not found");
      }

      if (updateResult.reason === "INVALID_DATES") {
        throw new AppError(400, "Due date cannot be earlier than start date");
      }
    }

    return res.status(200).json({
      message: "Project updated successfully",
      project: updateResult.project,
    });
  } catch (error) {
    return next(error);
  }
}

export async function deleteProjectController(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    if (!req.membership) {
      throw new AppError(403, "Organization membership required");
    }

    const projectId = req.params.projectId;

    if (typeof projectId !== "string") {
      throw new AppError(400, "Invalid project ID");
    }

    const result = await deleteProject({
      organizationId: req.membership.organizationId,
      projectId,
    });

    if (!result.success) {
      throw new AppError(404, "Project not found");
    }

    return res.status(200).json({
      message: "Project deleted successfully",
    });
  } catch (error) {
    return next(error);
  }
}
