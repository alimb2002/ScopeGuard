import type { GraphQLContext } from "./context.js";

import {
  createProject as createProjectService,
  getProjectById,
  updateProject as updateProjectService,
  deleteProject as deleteProjectService,
  getProjects as getProjectsService,
  assignProjectMember as assignProjectMemberService,
  removeProjectMember as removeProjectMemberService,
} from "../services/project.service.js";

import { createGraphQLError } from "./errors.js";

import {
  getOrganizationMembership,
  hasOrganizationAccess,
} from "./authorization.js";

import {
  createProjectSchema,
  updateProjectSchema,
} from "../schemas/project.schema.js";

import { z } from "zod";
import prisma from "../lib/prisma.js";

const projectQuerySchema = z.object({
  organizationId: z.uuid(),
  projectId: z.uuid(),
});

const projectAssignmentMutationSchema = z
  .object({
    organizationId: z.uuid(),
    projectId: z.uuid(),
    membershipId: z.uuid(),
  })
  .strict();

const projectsQuerySchema = z.object({
  organizationId: z.uuid(),
  page: z.number().int().min(1),
  limit: z.number().int().min(1).max(100),
  filter: z
    .object({
      status: z.enum([
        "PLANNING",
        "ACTIVE",
        "ON_HOLD",
        "COMPLETED",
        "CANCELLED",
      ]),
    })
    .strict()
    .nullable()
    .optional(),
  sortBy: z.enum(["CREATED_AT", "NAME", "BUDGET"]).default("CREATED_AT"),
  sortDirection: z.enum(["ASC", "DESC"]).default("DESC"),
});

const createProjectMutationSchema = z.object({
  organizationId: z.uuid(),
});

const updateProjectMutationSchema = z.object({
  organizationId: z.uuid(),
  projectId: z.uuid(),
});

const deleteProjectMutationSchema = z.object({
  organizationId: z.uuid(),
  projectId: z.uuid(),
});

export const resolvers = {
  Query: {
    hello: () => "Hello from ScopeGuard!",

    me: (_parent: unknown, _args: unknown, context: GraphQLContext) => {
      return context.req.user;
    },

    project: async (
      _parent: unknown,
      args: {
        organizationId: string;
        projectId: string;
      },
      context: GraphQLContext,
    ) => {
      const user = context.req.user;

      if (!user) {
        throw createGraphQLError("Authentication required", "UNAUTHENTICATED");
      }

      const validation = projectQuerySchema.safeParse(args);

      if (!validation.success) {
        throw createGraphQLError(
          "Invalid project query arguments",
          "BAD_USER_INPUT",
        );
      }

      const membership = user.memberships.find(
        (item) => item.organization.id === validation.data.organizationId,
      );

      if (!membership) {
        throw createGraphQLError("Organization access denied", "FORBIDDEN");
      }

      return getProjectById({
        organizationId: validation.data.organizationId,
        projectId: validation.data.projectId,
        membershipId: membership.id,
        role: membership.role,
      });
    },

    projects: async (
      _parent: unknown,
      args: {
        organizationId: string;
        page: number;
        limit: number;
        filter?: {
          status?:
            | "PLANNING"
            | "ACTIVE"
            | "ON_HOLD"
            | "COMPLETED"
            | "CANCELLED";
        } | null;
        sortBy?: "CREATED_AT" | "NAME" | "BUDGET";
        sortDirection?: "ASC" | "DESC";
      },
      context: GraphQLContext,
    ) => {
      const user = context.req.user;

      if (!user) {
        throw createGraphQLError("Authentication required", "UNAUTHENTICATED");
      }

      const validation = projectsQuerySchema.safeParse(args);

      if (!validation.success) {
        throw createGraphQLError(
          "Invalid project query arguments",
          "BAD_USER_INPUT",
          validation.error.issues.map((issue) => ({
            field: issue.path.join("."),
            message: issue.message,
          })),
        );
      }

      const membership = user.memberships.find(
        (item) => item.organization.id === validation.data.organizationId,
      );

      if (!membership) {
        throw createGraphQLError("Organization access denied", "FORBIDDEN");
      }

      const sortByMap = {
        CREATED_AT: "createdAt",
        NAME: "name",
        BUDGET: "budget",
      } as const;

      return getProjectsService({
        organizationId: membership.organization.id,
        membershipId: membership.id,
        role: membership.role,
        page: validation.data.page,
        limit: validation.data.limit,
        status: validation.data.filter?.status,
        sortBy: sortByMap[validation.data.sortBy],
        sortDirection: validation.data.sortDirection.toLowerCase() as
          | "asc"
          | "desc",
      });
    },
  },

  Project: {
    assignments: async (parent: {
      id: string;
      organizationId: string;
      assignments?: Array<{
        id: string;
        projectId: string;
        membershipId: string;
      }>;
    }) => {
      const assignments =
        parent.assignments ??
        (await prisma.projectAssignment.findMany({
          where: {
            projectId: parent.id,
          },
        }));

      // Carry the parent project's organization into each assignment so the
      // nested resolver can verify that its membership belongs to this project.
      return assignments.map((assignment) => ({
        ...assignment,
        organizationId: parent.organizationId,
      }));
    },

    budget: (
      parent: { budget: unknown; organizationId: string },
      _args: unknown,
      context: GraphQLContext,
    ) => {
      const membership = getOrganizationMembership(
        context.req.user,
        parent.organizationId,
      );

      if (!membership || membership.role === "DEVELOPER") {
        return null;
      }

      return parent.budget;
    },
  },

  ProjectAssignment: {
    membership: async (
      parent: { membershipId: string; organizationId: string },
      _args: unknown,
      context: GraphQLContext,
    ) => {
      const membership = await context.loaders.membershipLoader.load(
        parent.membershipId,
      );

      if (
        !membership ||
        membership.organizationId !== parent.organizationId ||
        !hasOrganizationAccess(context.req.user, parent.organizationId)
      ) {
        throw createGraphQLError(
          "Access to this membership is forbidden",
          "FORBIDDEN",
        );
      }

      return membership;
    },
  },

  Membership: {
    organization: async (
      parent: { organizationId: string },
      _args: unknown,
      context: GraphQLContext,
    ) => {
      if (!hasOrganizationAccess(context.req.user, parent.organizationId)) {
        throw createGraphQLError(
          "Access to this organization is forbidden",
          "FORBIDDEN",
        );
      }

      return prisma.organization.findFirst({
        where: {
          id: parent.organizationId,
          deletedAt: null,
        },
        select: {
          id: true,
          name: true,
        },
      });
    },

    user: (
      parent: { userId: string; organizationId: string },
      _args: unknown,
      context: GraphQLContext,
    ) => {
      if (!hasOrganizationAccess(context.req.user, parent.organizationId)) {
        throw createGraphQLError(
          "Access to this membership is forbidden",
          "FORBIDDEN",
        );
      }

      return context.loaders.userLoader.load(parent.userId);
    },
  },

  User: {
    memberships: (
      parent: { id: string },
      _args: unknown,
      context: GraphQLContext,
    ) => {
      const accessibleOrganizationIds =
        context.req.user?.memberships.map(
          (membership) => membership.organization.id,
        ) ?? [];

      if (accessibleOrganizationIds.length === 0) {
        return [];
      }

      // A user can only see this person's memberships in organizations
      // that the currently authenticated user can also access.
      return prisma.membership.findMany({
        where: {
          userId: parent.id,
          organizationId: {
            in: accessibleOrganizationIds,
          },
        },
      });
    },
  },

  Mutation: {
    createProject: async (
      _parent: unknown,
      args: {
        organizationId: string;
        input: unknown;
      },
      context: GraphQLContext,
    ) => {
      const user = context.req.user;

      if (!user) {
        throw createGraphQLError("Authentication required", "UNAUTHENTICATED");
      }

      const organizationValidation = createProjectMutationSchema.safeParse({
        organizationId: args.organizationId,
      });

      if (!organizationValidation.success) {
        throw createGraphQLError("Invalid organization ID", "BAD_USER_INPUT");
      }

      const inputValidation = createProjectSchema.safeParse(args.input);

      if (!inputValidation.success) {
        throw createGraphQLError(
          "Invalid project data",
          "BAD_USER_INPUT",
          inputValidation.error.issues.map((issue) => ({
            field: issue.path.join("."),
            message: issue.message,
          })),
        );
      }

      const membership = user.memberships.find(
        (item) =>
          item.organization.id === organizationValidation.data.organizationId,
      );

      if (!membership) {
        throw createGraphQLError("Organization access denied", "FORBIDDEN");
      }

      if (membership.role !== "OWNER" && membership.role !== "MANAGER") {
        throw createGraphQLError(
          "You don't have permission to create projects",
          "FORBIDDEN",
        );
      }

      return createProjectService({
        organizationId: membership.organization.id,
        ...inputValidation.data,
      });
    },

    updateProject: async (
      _parent: unknown,
      args: {
        organizationId: string;
        projectId: string;
        input: unknown;
      },
      context: GraphQLContext,
    ) => {
      const user = context.req.user;

      if (!user) {
        throw createGraphQLError("Authentication required", "UNAUTHENTICATED");
      }

      // 1. Validate organization and project IDs.
      const idValidation = updateProjectMutationSchema.safeParse({
        organizationId: args.organizationId,
        projectId: args.projectId,
      });

      if (!idValidation.success) {
        throw createGraphQLError(
          "Invalid project update arguments",
          "BAD_USER_INPUT",
        );
      }

      // 2. Validate the update input.
      const inputValidation = updateProjectSchema.safeParse(args.input);

      if (!inputValidation.success) {
        throw createGraphQLError(
          "Invalid project data",
          "BAD_USER_INPUT",
          inputValidation.error.issues.map((issue) => ({
            field: issue.path.join("."),
            message: issue.message,
          })),
        );
      }

      // 3. Check organization membership.
      const membership = user.memberships.find(
        (item) => item.organization.id === idValidation.data.organizationId,
      );

      if (!membership) {
        throw createGraphQLError("Organization access denied", "FORBIDDEN");
      }

      // 4. Check permission.
      if (membership.role !== "OWNER" && membership.role !== "MANAGER") {
        throw createGraphQLError(
          "You don't have permission to update projects",
          "FORBIDDEN",
        );
      }

      // 5. Call the existing service.
      const result = await updateProjectService({
        organizationId: membership.organization.id,
        projectId: idValidation.data.projectId,
        data: inputValidation.data,
      });

      // 6. Convert service failures into GraphQL errors.
      if (!result.success) {
        if (result.reason === "PROJECT_NOT_FOUND") {
          throw createGraphQLError("Project not found", "NOT_FOUND");
        }

        if (result.reason === "INVALID_DATES") {
          throw createGraphQLError(
            "Due date cannot be earlier than start date",
            "BAD_USER_INPUT",
          );
        }
      }

      return result.project;
    },

    /**
     *
     * @param _parent Assign project member
     * @param args
     * @param context
     * @returns
     */
    assignProjectMember: async (
      _parent: unknown,
      args: {
        organizationId: string;
        projectId: string;
        membershipId: string;
      },
      context: GraphQLContext,
    ) => {
      const user = context.req.user;

      if (!user) {
        throw createGraphQLError("Authentication required", "UNAUTHENTICATED");
      }

      const validation = projectAssignmentMutationSchema.safeParse(args);

      if (!validation.success) {
        throw createGraphQLError(
          "Invalid project assignment arguments",
          "BAD_USER_INPUT",
          validation.error.issues.map((issue) => ({
            field: issue.path.join("."),
            message: issue.message,
          })),
        );
      }

      const { organizationId, projectId, membershipId } = validation.data;

      const membership = getOrganizationMembership(user, organizationId);

      if (!membership) {
        throw createGraphQLError("Organization access denied", "FORBIDDEN");
      }

      if (membership.role !== "OWNER" && membership.role !== "MANAGER") {
        throw createGraphQLError(
          "You don't have permission to assign project members",
          "FORBIDDEN",
        );
      }

      const result = await assignProjectMemberService({
        organizationId: membership.organization.id,
        projectId,
        membershipId,
      });

      if (!result.success) {
        if (result.reason === "PROJECT_NOT_FOUND") {
          throw createGraphQLError("Project not found", "NOT_FOUND");
        }

        if (result.reason === "MEMBERSHIP_NOT_FOUND") {
          throw createGraphQLError(
            "Membership not found in this organization",
            "NOT_FOUND",
          );
        }

        if (result.reason === "ALREADY_ASSIGNED") {
          throw createGraphQLError(
            "This member is already assigned to the project",
            "CONFLICT",
          );
        }
      }

      const project = await getProjectById({
        organizationId,
        projectId,
        membershipId: membership.id,
        role: membership.role,
        includeRelations: true,
      });

      if (!project) {
        throw createGraphQLError("Project not found", "NOT_FOUND");
      }

      return {
        success: true,
        project,
      };
    },

    removeProjectMember: async (
      _parent: unknown,
      args: {
        organizationId: string;
        projectId: string;
        membershipId: string;
      },
      context: GraphQLContext,
    ) => {
      const user = context.req.user;

      if (!user) {
        throw createGraphQLError("Authentication required", "UNAUTHENTICATED");
      }

      const validation = projectAssignmentMutationSchema.safeParse(args);

      if (!validation.success) {
        throw createGraphQLError(
          "Invalid project assignment arguments",
          "BAD_USER_INPUT",
          validation.error.issues.map((issue) => ({
            field: issue.path.join("."),
            message: issue.message,
          })),
        );
      }

      const { organizationId, projectId, membershipId } = validation.data;

      const membership = getOrganizationMembership(user, organizationId);

      if (!membership) {
        throw createGraphQLError("Organization access denied", "FORBIDDEN");
      }

      if (membership.role !== "OWNER" && membership.role !== "MANAGER") {
        throw createGraphQLError(
          "You don't have permission to remove project members",
          "FORBIDDEN",
        );
      }

      const result = await removeProjectMemberService({
        organizationId: membership.organization.id,
        projectId,
        membershipId,
      });

      if (!result.success) {
        if (result.reason === "PROJECT_NOT_FOUND") {
          throw createGraphQLError("Project not found", "NOT_FOUND");
        }

        if (result.reason === "MEMBERSHIP_NOT_FOUND") {
          throw createGraphQLError(
            "Membership not found in this organization",
            "NOT_FOUND",
          );
        }

        if (result.reason === "ASSIGNMENT_NOT_FOUND") {
          throw createGraphQLError(
            "This member is not assigned to the project",
            "NOT_FOUND",
          );
        }
      }

      const project = await getProjectById({
        organizationId,
        projectId,
        membershipId: membership.id,
        role: membership.role,
        includeRelations: true,
      });

      if (!project) {
        throw createGraphQLError("Project not found", "NOT_FOUND");
      }

      return {
        success: true,
        project,
      };
    },
    /**
     * delete project
     * @param _parent
     * @param args
     * @param context
     * @returns
     */
    deleteProject: async (
      _parent: unknown,
      args: { organizationId: string; projectId: string },
      context: GraphQLContext,
    ) => {
      const user = context.req.user;

      if (!user) {
        throw createGraphQLError("Authentication required", "UNAUTHENTICATED");
      }

      const validation = deleteProjectMutationSchema.safeParse(args);

      if (!validation.success) {
        throw createGraphQLError(
          "Invalid project deletion arguments",
          "BAD_USER_INPUT",
        );
      }

      const membership = user.memberships.find(
        (item) => item.organization.id === validation.data.organizationId,
      );

      if (!membership) {
        throw createGraphQLError("Organization access denied", "FORBIDDEN");
      }

      if (membership.role !== "OWNER") {
        throw createGraphQLError(
          "Only organization owners can delete projects",
          "FORBIDDEN",
        );
      }

      const result = await deleteProjectService({
        organizationId: membership.organization.id,
        projectId: validation.data.projectId,
      });

      if (!result.success) {
        throw createGraphQLError("Project not found", "NOT_FOUND");
      }

      return true;
    },
  },
};
