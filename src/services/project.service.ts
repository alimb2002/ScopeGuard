import prisma from "../lib/prisma.js";

const projectRelationsInclude = {
  assignments: {
    include: {
      membership: {
        include: {
          user: true,
        },
      },
    },
  },
} as const;

interface AssignProjectMemberInput {
  organizationId: string;
  projectId: string;
  membershipId: string;
}

interface GetProjectByIdInput {
  organizationId: string;
  projectId: string;
  membershipId: string;
  role: string;
  includeRelations?: boolean;
}

interface CreateProjectInput {
  organizationId: string;
  name: string;
  description?: string;
  budget?: string;
  startDate?: Date;
  dueDate?: Date;
}

interface GetProjectsInput {
  organizationId: string;
  membershipId: string;
  role: string;
  page: number;
  limit: number;
  status?: "PLANNING" | "ACTIVE" | "ON_HOLD" | "COMPLETED" | "CANCELLED";
  sortBy?: "createdAt" | "name" | "budget";
  sortDirection?: "asc" | "desc";
  includeRelations?: boolean;
}

/**
 * Get projects
 */
/**
 * Get projects with filtering, sorting and pagination.
 */
export async function getProjects({
  organizationId,
  membershipId,
  role,
  page,
  limit,
  status,
  sortBy = "createdAt",
  sortDirection = "desc",
  includeRelations = false,
}: GetProjectsInput) {
  const where = {
    organizationId,
    deletedAt: null,
    ...(status && { status }),
    ...(role === "OWNER" || role === "MANAGER"
      ? {}
      : {
          assignments: {
            some: {
              membershipId,
            },
          },
        }),
  };

  const skip = (page - 1) * limit;

  const orderBy =
    sortBy === "name"
      ? [{ name: sortDirection }, { id: "desc" as const }]
      : sortBy === "budget"
        ? [{ budget: sortDirection }, { id: "desc" as const }]
        : [{ createdAt: sortDirection }, { id: "desc" as const }];

  const [projects, totalCount] = await Promise.all([
    prisma.project.findMany({
      where,
      skip,
      take: limit,
      orderBy,
      ...(includeRelations && {
        include: projectRelationsInclude,
      }),
    }),
    prisma.project.count({ where }),
  ]);

  return {
    projects,
    totalCount,
    page,
    limit,
    totalPages: Math.ceil(totalCount / limit),
  };
}

/**
 * Create a project
 */
export async function createProject({
  organizationId,
  name,
  description,
  budget,
  startDate,
  dueDate,
}: CreateProjectInput) {
  return prisma.project.create({
    data: {
      name,
      description,
      budget,
      startDate,
      dueDate,
      organizationId,
    },
  });
}

/**
 * Get project by ID
 */
export async function getProjectById({
  organizationId,
  projectId,
  membershipId,
  role,
  includeRelations = false,
}: GetProjectByIdInput) {
  const project = await prisma.project.findFirst({
    where: {
      id: projectId,
      organizationId,
      deletedAt: null,
      ...(role === "OWNER" || role === "MANAGER"
        ? {}
        : {
            assignments: {
              some: {
                membershipId,
              },
            },
          }),
    },
    ...(includeRelations && {
      include: projectRelationsInclude,
    }),
  });

  return project;
}

/**
 * Assign project member
 */
export async function assignProjectMember({
  organizationId,
  projectId,
  membershipId,
}: AssignProjectMemberInput) {
  const project = await prisma.project.findFirst({
    where: {
      id: projectId,
      organizationId,
      deletedAt: null,
    },
    select: {
      id: true,
    },
  });

  if (!project) {
    return {
      success: false as const,
      reason: "PROJECT_NOT_FOUND" as const,
    };
  }

  const membership = await prisma.membership.findFirst({
    where: {
      id: membershipId,
      organizationId,
    },
    select: {
      id: true,
    },
  });

  if (!membership) {
    return {
      success: false as const,
      reason: "MEMBERSHIP_NOT_FOUND" as const,
    };
  }

  try {
    const assignment = await prisma.projectAssignment.create({
      data: {
        projectId,
        membershipId,
      },
    });

    return {
      success: true as const,
      assignment,
    };
  } catch (error) {
    if (
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      error.code === "P2002"
    ) {
      return {
        success: false as const,
        reason: "ALREADY_ASSIGNED" as const,
      };
    }

    throw error;
  }
}

interface RemoveProjectMemberInput {
  organizationId: string;
  projectId: string;
  membershipId: string;
}

/**
 * Remove project member
 */
export async function removeProjectMember({
  organizationId,
  projectId,
  membershipId,
}: RemoveProjectMemberInput) {
  const project = await prisma.project.findFirst({
    where: {
      id: projectId,
      organizationId,
      deletedAt: null,
    },
    select: {
      id: true,
    },
  });

  if (!project) {
    return {
      success: false as const,
      reason: "PROJECT_NOT_FOUND" as const,
    };
  }

  const membership = await prisma.membership.findFirst({
    where: {
      id: membershipId,
      organizationId,
    },
    select: {
      id: true,
    },
  });

  if (!membership) {
    return {
      success: false as const,
      reason: "MEMBERSHIP_NOT_FOUND" as const,
    };
  }

  const assignment = await prisma.projectAssignment.findUnique({
    where: {
      projectId_membershipId: {
        projectId,
        membershipId,
      },
    },
  });

  if (!assignment) {
    return {
      success: false as const,
      reason: "ASSIGNMENT_NOT_FOUND" as const,
    };
  }

  await prisma.projectAssignment.delete({
    where: {
      projectId_membershipId: {
        projectId,
        membershipId,
      },
    },
  });

  return {
    success: true as const,
  };
}

interface UpdateProjectInput {
  organizationId: string;
  projectId: string;
  data: {
    name?: string;
    description?: string;
    budget?: string;
    status?: "PLANNING" | "ACTIVE" | "ON_HOLD" | "COMPLETED" | "CANCELLED";
    startDate?: Date;
    dueDate?: Date;
  };
}

/**
 * Update project
 */
export async function updateProject({
  organizationId,
  projectId,
  data,
}: UpdateProjectInput) {
  const existingProject = await prisma.project.findFirst({
    where: {
      id: projectId,
      organizationId,
      deletedAt: null,
    },
  });

  if (!existingProject) {
    return {
      success: false as const,
      reason: "PROJECT_NOT_FOUND" as const,
    };
  }

  const startDate = data.startDate ?? existingProject.startDate;
  const dueDate = data.dueDate ?? existingProject.dueDate;

  if (startDate && dueDate && dueDate < startDate) {
    return {
      success: false as const,
      reason: "INVALID_DATES" as const,
    };
  }

  const project = await prisma.project.update({
    where: {
      id: existingProject.id,
    },
    data: {
      ...data,
      budget: data.budget,
    },
  });

  return {
    success: true as const,
    project,
  };
}

interface DeleteProjectInput {
  organizationId: string;
  projectId: string;
}

/**
 * Soft-delete project
 */
export async function deleteProject({
  organizationId,
  projectId,
}: DeleteProjectInput) {
  const project = await prisma.project.findFirst({
    where: {
      id: projectId,
      organizationId,
      deletedAt: null,
    },
    select: {
      id: true,
    },
  });

  if (!project) {
    return {
      success: false as const,
      reason: "PROJECT_NOT_FOUND" as const,
    };
  }

  await prisma.project.update({
    where: {
      id: project.id,
    },
    data: {
      deletedAt: new Date(),
    },
  });

  return {
    success: true as const,
  };
}
