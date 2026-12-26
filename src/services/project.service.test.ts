import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  assignProjectMember,
  deleteProject,
  getProjectById,
  removeProjectMember,
  updateProject,
} from "./project.service.js";

const {
  projectFindFirst,
  projectUpdate,
  membershipFindFirst,
  assignmentCreate,
  assignmentFindUnique,
  assignmentDelete,
} = vi.hoisted(() => ({
  projectFindFirst: vi.fn(),
  projectUpdate: vi.fn(),
  membershipFindFirst: vi.fn(),
  assignmentCreate: vi.fn(),
  assignmentFindUnique: vi.fn(),
  assignmentDelete: vi.fn(),
}));

vi.mock("../lib/prisma.js", () => ({
  default: {
    project: {
      findFirst: projectFindFirst,
      update: projectUpdate,
    },
    membership: {
      findFirst: membershipFindFirst,
    },
    projectAssignment: {
      create: assignmentCreate,
      findUnique: assignmentFindUnique,
      delete: assignmentDelete,
    },
  },
}));

describe("getProjectById", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("allows an OWNER to retrieve a project without an assignment", async () => {
    const project = {
      id: "project-1",
      name: "Website Redesign",
    };

    projectFindFirst.mockResolvedValue(project);

    const result = await getProjectById({
      organizationId: "organization-1",
      projectId: "project-1",
      membershipId: "membership-1",
      role: "OWNER",
    });

    expect(result).toEqual(project);

    expect(projectFindFirst).toHaveBeenCalledWith({
      where: {
        id: "project-1",
        organizationId: "organization-1",
        deletedAt: null,
      },
    });
  });

  it("allows a MANAGER to retrieve a project without an assignment", async () => {
    projectFindFirst.mockResolvedValue({
      id: "project-1",
      name: "Website Redesign",
    });

    const result = await getProjectById({
      organizationId: "organization-1",
      projectId: "project-1",
      membershipId: "membership-2",
      role: "MANAGER",
    });

    expect(result).not.toBeNull();

    expect(projectFindFirst).toHaveBeenCalledWith({
      where: {
        id: "project-1",
        organizationId: "organization-1",
        deletedAt: null,
      },
    });
  });

  it("requires a project assignment for a DEVELOPER", async () => {
    projectFindFirst.mockResolvedValue(null);

    const result = await getProjectById({
      organizationId: "organization-1",
      projectId: "project-1",
      membershipId: "membership-3",
      role: "DEVELOPER",
    });

    expect(result).toBeNull();

    expect(projectFindFirst).toHaveBeenCalledWith({
      where: {
        id: "project-1",
        organizationId: "organization-1",
        deletedAt: null,
        assignments: {
          some: {
            membershipId: "membership-3",
          },
        },
      },
    });
  });
});

describe("assignProjectMember", () => {
  const input = {
    organizationId: "organization-1",
    projectId: "project-1",
    membershipId: "membership-1",
  };

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("returns PROJECT_NOT_FOUND when the project does not exist", async () => {
    projectFindFirst.mockResolvedValue(null);

    const result = await assignProjectMember(input);

    expect(result).toEqual({
      success: false,
      reason: "PROJECT_NOT_FOUND",
    });

    expect(membershipFindFirst).not.toHaveBeenCalled();
    expect(assignmentCreate).not.toHaveBeenCalled();
  });

  it("returns MEMBERSHIP_NOT_FOUND when the membership does not belong to the organization", async () => {
    projectFindFirst.mockResolvedValue({ id: input.projectId });
    membershipFindFirst.mockResolvedValue(null);

    const result = await assignProjectMember(input);

    expect(result).toEqual({
      success: false,
      reason: "MEMBERSHIP_NOT_FOUND",
    });

    expect(assignmentCreate).not.toHaveBeenCalled();
  });

  it("creates an assignment when the project and membership exist", async () => {
    const assignment = {
      id: "assignment-1",
      projectId: input.projectId,
      membershipId: input.membershipId,
    };

    projectFindFirst.mockResolvedValue({ id: input.projectId });
    membershipFindFirst.mockResolvedValue({ id: input.membershipId });
    assignmentCreate.mockResolvedValue(assignment);

    const result = await assignProjectMember(input);

    expect(result).toEqual({
      success: true,
      assignment,
    });

    expect(assignmentCreate).toHaveBeenCalledWith({
      data: {
        projectId: input.projectId,
        membershipId: input.membershipId,
      },
    });
  });

  it("returns ALREADY_ASSIGNED when Prisma reports a duplicate assignment", async () => {
    projectFindFirst.mockResolvedValue({ id: input.projectId });
    membershipFindFirst.mockResolvedValue({ id: input.membershipId });

    assignmentCreate.mockRejectedValue({
      code: "P2002",
    });

    const result = await assignProjectMember(input);

    expect(result).toEqual({
      success: false,
      reason: "ALREADY_ASSIGNED",
    });
  });

  it("rethrows unexpected database errors", async () => {
    const databaseError = new Error("Database unavailable");

    projectFindFirst.mockResolvedValue({ id: input.projectId });
    membershipFindFirst.mockResolvedValue({ id: input.membershipId });
    assignmentCreate.mockRejectedValue(databaseError);

    await expect(assignProjectMember(input)).rejects.toBe(databaseError);
  });
});

describe("removeProjectMember", () => {
  const input = {
    organizationId: "organization-1",
    projectId: "project-1",
    membershipId: "membership-1",
  };

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("returns PROJECT_NOT_FOUND when the project does not exist", async () => {
    projectFindFirst.mockResolvedValue(null);

    const result = await removeProjectMember(input);

    expect(result).toEqual({
      success: false,
      reason: "PROJECT_NOT_FOUND",
    });

    expect(membershipFindFirst).not.toHaveBeenCalled();
    expect(assignmentFindUnique).not.toHaveBeenCalled();
    expect(assignmentDelete).not.toHaveBeenCalled();
  });

  it("returns MEMBERSHIP_NOT_FOUND when the membership does not exist", async () => {
    projectFindFirst.mockResolvedValue({ id: input.projectId });
    membershipFindFirst.mockResolvedValue(null);

    const result = await removeProjectMember(input);

    expect(result).toEqual({
      success: false,
      reason: "MEMBERSHIP_NOT_FOUND",
    });

    expect(assignmentFindUnique).not.toHaveBeenCalled();
    expect(assignmentDelete).not.toHaveBeenCalled();
  });

  it("returns ASSIGNMENT_NOT_FOUND when the assignment does not exist", async () => {
    projectFindFirst.mockResolvedValue({ id: input.projectId });
    membershipFindFirst.mockResolvedValue({ id: input.membershipId });
    assignmentFindUnique.mockResolvedValue(null);

    const result = await removeProjectMember(input);

    expect(result).toEqual({
      success: false,
      reason: "ASSIGNMENT_NOT_FOUND",
    });

    expect(assignmentDelete).not.toHaveBeenCalled();
  });

  it("removes an existing project assignment", async () => {
    projectFindFirst.mockResolvedValue({ id: input.projectId });
    membershipFindFirst.mockResolvedValue({ id: input.membershipId });
    assignmentFindUnique.mockResolvedValue({
      projectId: input.projectId,
      membershipId: input.membershipId,
    });
    assignmentDelete.mockResolvedValue({});

    const result = await removeProjectMember(input);

    expect(result).toEqual({
      success: true,
    });

    expect(assignmentDelete).toHaveBeenCalledWith({
      where: {
        projectId_membershipId: {
          projectId: input.projectId,
          membershipId: input.membershipId,
        },
      },
    });
  });
});

describe("updateProject", () => {
  const input = {
    organizationId: "organization-1",
    projectId: "project-1",
  };

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("returns PROJECT_NOT_FOUND when the project does not exist", async () => {
    projectFindFirst.mockResolvedValue(null);

    const result = await updateProject({
      ...input,
      data: { name: "Updated Project" },
    });

    expect(result).toEqual({
      success: false,
      reason: "PROJECT_NOT_FOUND",
    });

    expect(projectUpdate).not.toHaveBeenCalled();
  });

  it("updates a project successfully", async () => {
    const existingProject = {
      id: input.projectId,
      startDate: new Date("2026-12-20"),
      dueDate: new Date("2026-12-30"),
    };

    const updatedProject = {
      ...existingProject,
      name: "Updated Project",
    };

    projectFindFirst.mockResolvedValue(existingProject);
    projectUpdate.mockResolvedValue(updatedProject);

    const result = await updateProject({
      ...input,
      data: { name: "Updated Project" },
    });

    expect(result).toEqual({
      success: true,
      project: updatedProject,
    });

    expect(projectUpdate).toHaveBeenCalledWith({
      where: { id: input.projectId },
      data: {
        name: "Updated Project",
        budget: undefined,
      },
    });
  });

  it("rejects a due date earlier than the existing start date", async () => {
    projectFindFirst.mockResolvedValue({
      id: input.projectId,
      startDate: new Date("2026-12-25"),
      dueDate: new Date("2026-12-30"),
    });

    const result = await updateProject({
      ...input,
      data: {
        dueDate: new Date("2026-12-20"),
      },
    });

    expect(result).toEqual({
      success: false,
      reason: "INVALID_DATES",
    });

    expect(projectUpdate).not.toHaveBeenCalled();
  });

  it("rejects a start date later than the existing due date", async () => {
    projectFindFirst.mockResolvedValue({
      id: input.projectId,
      startDate: new Date("2026-12-20"),
      dueDate: new Date("2026-12-25"),
    });

    const result = await updateProject({
      ...input,
      data: {
        startDate: new Date("2026-12-30"),
      },
    });

    expect(result).toEqual({
      success: false,
      reason: "INVALID_DATES",
    });

    expect(projectUpdate).not.toHaveBeenCalled();
  });

  it("allows an update when the resulting date range is valid", async () => {
    const existingProject = {
      id: input.projectId,
      startDate: new Date("2026-12-20"),
      dueDate: new Date("2026-12-30"),
    };

    const updatedProject = {
      ...existingProject,
      dueDate: new Date("2027-01-05"),
    };

    projectFindFirst.mockResolvedValue(existingProject);
    projectUpdate.mockResolvedValue(updatedProject);

    const result = await updateProject({
      ...input,
      data: {
        dueDate: new Date("2027-01-05"),
      },
    });

    expect(result).toEqual({
      success: true,
      project: updatedProject,
    });

    expect(projectUpdate).toHaveBeenCalled();
  });
});

describe("deleteProject", () => {
  const input = {
    organizationId: "organization-1",
    projectId: "project-1",
  };

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("returns PROJECT_NOT_FOUND when the project does not exist", async () => {
    projectFindFirst.mockResolvedValue(null);

    const result = await deleteProject(input);

    expect(result).toEqual({
      success: false,
      reason: "PROJECT_NOT_FOUND",
    });

    expect(projectUpdate).not.toHaveBeenCalled();
  });

  it("soft deletes an existing project", async () => {
    projectFindFirst.mockResolvedValue({
      id: input.projectId,
    });

    projectUpdate.mockResolvedValue({
      id: input.projectId,
      deletedAt: new Date(),
    });

    const result = await deleteProject(input);

    expect(result).toEqual({
      success: true,
    });

    expect(projectUpdate).toHaveBeenCalledWith({
      where: {
        id: input.projectId,
      },
      data: {
        deletedAt: expect.any(Date),
      },
    });
  });
});
