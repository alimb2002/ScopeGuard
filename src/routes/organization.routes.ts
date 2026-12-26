import { Router } from "express";
import { authenticate } from "../middleware/auth.middleware.js";
import { requireOrganizationMembership } from "../middleware/organization.middleware.js";
import { requirePermission } from "../middleware/permission.middleware.js";
import { permissions } from "../constants/permissions.js";

import {
  createOrganization,
  getOrganizations,
  checkOrganizationAccess,
  testOrganizationPermission,
} from "../controllers/organization.controller.js";

const organizationRouter = Router();

organizationRouter.post("/", authenticate, createOrganization);

organizationRouter.get("/", authenticate, getOrganizations);

organizationRouter.get(
  "/:organizationId/access",
  authenticate,
  requireOrganizationMembership,
  checkOrganizationAccess,
);

organizationRouter.post(
  "/:organizationId/permission-test",
  authenticate,
  requireOrganizationMembership,
  requirePermission(permissions.PROJECT_CREATE),
  testOrganizationPermission,
);

export default organizationRouter;
