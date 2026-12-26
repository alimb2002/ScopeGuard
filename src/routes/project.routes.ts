import { Router } from "express";

import { authenticate } from "../middleware/auth.middleware.js";
import { requireOrganizationMembership } from "../middleware/organization.middleware.js";
import { requirePermission } from "../middleware/permission.middleware.js";

import { permissions } from "../constants/permissions.js";

import {
  createProject,
  getProjects,
  assignProjectMemberController,
  removeProjectMemberController,
  getProjectByIdController,
  updateProjectController,
  deleteProjectController,
} from "../controllers/project.controller.js";

const projectRouter = Router({ mergeParams: true });

///organizations/:organizationId/projects
projectRouter.post(
  "/",
  authenticate,
  requireOrganizationMembership,
  requirePermission(permissions.PROJECT_CREATE),
  createProject,
);

projectRouter.get(
  "/",
  authenticate,
  requireOrganizationMembership,
  requirePermission(permissions.PROJECT_READ),
  getProjects,
);

projectRouter.get(
  "/:projectId",
  authenticate,
  requireOrganizationMembership,
  requirePermission(permissions.PROJECT_READ),
  getProjectByIdController,
);
projectRouter.patch(
  "/:projectId",
  authenticate,
  requireOrganizationMembership,
  requirePermission(permissions.PROJECT_UPDATE),
  updateProjectController,
);

projectRouter.post(
  "/:projectId/assignments",
  authenticate,
  requireOrganizationMembership,
  requirePermission(permissions.PROJECT_ASSIGN),
  assignProjectMemberController,
);

projectRouter.delete(
  "/:projectId/assignments/:membershipId",
  authenticate,
  requireOrganizationMembership,
  requirePermission(permissions.PROJECT_ASSIGN),
  removeProjectMemberController,
);

projectRouter.delete(
  "/:projectId",
  authenticate,
  requireOrganizationMembership,
  requirePermission(permissions.PROJECT_DELETE),
  deleteProjectController,
);

export default projectRouter;
