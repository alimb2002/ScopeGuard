import express from "express";
import request from "supertest";
import app from "./app.js";
import { AppError } from "./utils/app-error.js";
import { errorHandler } from "./middleware/error.middleware.js";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { SignJWT } from "jose";
import { requireOrganizationMembership } from "./middleware/organization.middleware.js";
import { requirePermission } from "./middleware/permission.middleware.js";
import { permissions } from "./constants/permissions.js";
import { authenticate } from "./middleware/auth.middleware.js";

const {
  userFindUnique,
  membershipFindUnique,
  projectCreate,
  projectFindMany,
  projectCount,
  projectFindFirst,
  projectUpdate,
  membershipFindFirst,
  projectAssignmentCreate,
  projectAssignmentFindUnique,
  projectAssignmentDelete,
} = vi.hoisted(() => ({
  userFindUnique: vi.fn(),
  membershipFindUnique: vi.fn(),
  projectCreate: vi.fn(),
  projectFindMany: vi.fn(),
  projectCount: vi.fn(),
  projectFindFirst: vi.fn(),
  projectUpdate: vi.fn(),
  membershipFindFirst: vi.fn(),
  projectAssignmentCreate: vi.fn(),
  projectAssignmentFindUnique: vi.fn(),
  projectAssignmentDelete: vi.fn(),
}));

vi.mock("./lib/prisma.js", () => ({
  default: {
    user: { findUnique: userFindUnique },
    membership: {
      findUnique: membershipFindUnique,
      findFirst: membershipFindFirst,
    },
    projectAssignment: {
      create: projectAssignmentCreate,
      findUnique: projectAssignmentFindUnique,
      delete: projectAssignmentDelete,
    },
    project: {
      create: projectCreate,
      findMany: projectFindMany,
      count: projectCount,
      findFirst: projectFindFirst,
      update: projectUpdate,
    },
  },
}));

describe("GET /health", () => {
  it("returns the API health status", async () => {
    const response = await request(app).get("/health");

    expect(response.status).toBe(200);

    expect(response.body).toEqual({
      status: "ok",
      message: "ScopeGuard API is running",
    });
  });
});

describe("Error handling integration", () => {
  it("returns the correct response for an AppError", async () => {
    const testApp = express();

    testApp.get("/test-error", (_req, _res, next) => {
      next(new AppError(404, "Test resource not found"));
    });

    testApp.use(errorHandler);

    const response = await request(testApp).get("/test-error");

    expect(response.status).toBe(404);

    expect(response.body).toEqual({
      message: "Test resource not found",
    });
  });
});

describe("GET /me authentication integration", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("returns 401 when no token is provided", async () => {
    const response = await request(app).get("/me");

    expect(response.status).toBe(401);

    expect(response.body).toEqual({
      message: "Authentication required",
    });

    expect(userFindUnique).not.toHaveBeenCalled();
  });

  it("returns 401 when an invalid token is provided", async () => {
    const response = await request(app)
      .get("/me")
      .set("Authorization", "Bearer invalid-token");

    expect(response.status).toBe(401);

    expect(response.body).toEqual({
      message: "Invalid or expired token",
    });

    expect(userFindUnique).not.toHaveBeenCalled();
  });

  it("returns 200 when a valid token and existing user are provided", async () => {
    const user = {
      id: "test-user-id",
      name: "Test User",
      email: "test@example.com",
      memberships: [],
    };

    userFindUnique.mockResolvedValue(user);

    const secret = new TextEncoder().encode(process.env.JWT_SECRET!);

    const token = await new SignJWT({})
      .setProtectedHeader({ alg: "HS256" })
      .setSubject(user.id)
      .setIssuedAt()
      .setExpirationTime("15m")
      .sign(secret);

    const response = await request(app)
      .get("/me")
      .set("Authorization", `Bearer ${token}`);

    expect(response.status).toBe(200);

    expect(response.body).toEqual({
      message: "You are authenticated",
      user,
    });

    expect(userFindUnique).toHaveBeenCalledOnce();
    expect(userFindUnique).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          id: user.id,
        },
      }),
    );
  });
});

describe("Organization authorization integration", () => {
  const testUser = {
    id: "test-user-id",
    name: "Test User",
    email: "test@example.com",
    memberships: [],
  };

  const organizationId = "test-organization-id";

  const createAuthorizationApp = () => {
    const testApp = express();

    testApp.get(
      "/organizations/:organizationId/projects",
      authenticate,
      requireOrganizationMembership,
      requirePermission(permissions.PROJECT_READ),
      (_req, res) => {
        res.json({ message: "Projects accessed successfully" });
      },
    );

    testApp.delete(
      "/organizations/:organizationId/projects/:projectId",
      authenticate,
      requireOrganizationMembership,
      requirePermission(permissions.PROJECT_DELETE),
      (_req, res) => {
        res.json({ message: "Project deleted successfully" });
      },
    );

    testApp.use(errorHandler);

    return testApp;
  };

  const createToken = async () => {
    const secret = new TextEncoder().encode(process.env.JWT_SECRET!);

    return new SignJWT({})
      .setProtectedHeader({ alg: "HS256" })
      .setSubject(testUser.id)
      .setIssuedAt()
      .setExpirationTime("15m")
      .sign(secret);
  };

  const createMembership = (
    role: "OWNER" | "MANAGER" | "DEVELOPER" | "CLIENT",
    deletedAt: Date | null = null,
  ) => ({
    id: "test-membership-id",
    userId: testUser.id,
    organizationId,
    role,
    joinedAt: new Date(),
    organization: {
      id: organizationId,
      name: "Test Organization",
      deletedAt,
    },
  });

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("returns 403 when the user has no organization membership", async () => {
    userFindUnique.mockResolvedValue(testUser);
    membershipFindUnique.mockResolvedValue(null);

    const token = await createToken();
    const testApp = createAuthorizationApp();

    const response = await request(testApp)
      .get(`/organizations/${organizationId}/projects`)
      .set("Authorization", `Bearer ${token}`);

    expect(response.status).toBe(403);
    expect(response.body).toEqual({
      message: "You don't have access to this organization",
    });
  });

  it("returns 403 when the organization is soft-deleted", async () => {
    userFindUnique.mockResolvedValue(testUser);
    membershipFindUnique.mockResolvedValue(
      createMembership("OWNER", new Date()),
    );

    const token = await createToken();
    const testApp = createAuthorizationApp();

    const response = await request(testApp)
      .get(`/organizations/${organizationId}/projects`)
      .set("Authorization", `Bearer ${token}`);

    expect(response.status).toBe(403);
    expect(response.body).toEqual({
      message: "You don't have access to this organization",
    });
  });

  it("allows a DEVELOPER to access projects", async () => {
    userFindUnique.mockResolvedValue(testUser);
    membershipFindUnique.mockResolvedValue(createMembership("DEVELOPER"));

    const token = await createToken();
    const testApp = createAuthorizationApp();

    const response = await request(testApp)
      .get(`/organizations/${organizationId}/projects`)
      .set("Authorization", `Bearer ${token}`);

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      message: "Projects accessed successfully",
    });
  });

  it("returns 403 when a DEVELOPER tries to delete a project", async () => {
    userFindUnique.mockResolvedValue(testUser);
    membershipFindUnique.mockResolvedValue(createMembership("DEVELOPER"));

    const token = await createToken();
    const testApp = createAuthorizationApp();

    const response = await request(testApp)
      .delete(`/organizations/${organizationId}/projects/test-project-id`)
      .set("Authorization", `Bearer ${token}`);

    expect(response.status).toBe(403);
    expect(response.body).toEqual({
      message: "You don't have permission to perform this action",
    });
  });
});

describe("POST /organizations/:organizationId/projects", () => {
  const testUser = {
    id: "test-user-id",
    name: "Test User",
    email: "test@example.com",
    memberships: [],
  };

  const organizationId = "test-organization-id";

  const membership = {
    id: "test-membership-id",
    userId: testUser.id,
    organizationId,
    role: "OWNER",
    joinedAt: new Date(),
    organization: {
      id: organizationId,
      name: "Test Organization",
      deletedAt: null,
    },
  };

  const createToken = async () => {
    const secret = new TextEncoder().encode(process.env.JWT_SECRET!);

    return new SignJWT({})
      .setProtectedHeader({ alg: "HS256" })
      .setSubject(testUser.id)
      .setIssuedAt()
      .setExpirationTime("15m")
      .sign(secret);
  };

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("allows an OWNER to create a project", async () => {
    userFindUnique.mockResolvedValue(testUser);
    membershipFindUnique.mockResolvedValue(membership);

    const project = {
      id: "test-project-id",
      name: "Website Redesign",
      description: "Redesign the company website",
      budget: "10000",
      startDate: null,
      dueDate: null,
      status: "PLANNING",
      organizationId,
      createdAt: new Date(),
      updatedAt: new Date(),
      deletedAt: null,
    };

    projectCreate.mockResolvedValue(project);

    const token = await createToken();

    const response = await request(app)
      .post(`/organizations/${organizationId}/projects`)
      .set("Authorization", `Bearer ${token}`)
      .send({
        name: "Website Redesign",
        description: "Redesign the company website",
        budget: "10000",
      });

    expect(response.status).toBe(201);

    expect(response.body).toEqual({
      message: "Project created successfully",
      project: {
        ...project,
        createdAt: project.createdAt.toISOString(),
        updatedAt: project.updatedAt.toISOString(),
      },
    });

    expect(projectCreate).toHaveBeenCalledWith({
      data: expect.objectContaining({
        name: "Website Redesign",
        description: "Redesign the company website",
        budget: "10000",
        organizationId,
      }),
    });
  });

  it("returns 400 when project data is invalid", async () => {
    userFindUnique.mockResolvedValue(testUser);
    membershipFindUnique.mockResolvedValue(membership);

    const token = await createToken();

    const response = await request(app)
      .post(`/organizations/${organizationId}/projects`)
      .set("Authorization", `Bearer ${token}`)
      .send({
        name: "A",
        budget: "invalid-budget",
      });

    expect(response.status).toBe(400);

    expect(response.body.message).toBe("Invalid project data");

    expect(response.body.errors).toBeDefined();

    expect(projectCreate).not.toHaveBeenCalled();
  });
});

describe("GET /organizations/:organizationId/projects", () => {
  const testUser = {
    id: "test-user-id",
    name: "Test User",
    email: "test@example.com",
    memberships: [],
  };

  const organizationId = "test-organization-id";

  const createMembership = (role: "OWNER" | "MANAGER" | "DEVELOPER") => ({
    id: "test-membership-id",
    userId: testUser.id,
    organizationId,
    role,
    joinedAt: new Date(),
    organization: {
      id: organizationId,
      name: "Test Organization",
      deletedAt: null,
    },
  });

  const createToken = async () => {
    const secret = new TextEncoder().encode(process.env.JWT_SECRET!);

    return new SignJWT({})
      .setProtectedHeader({ alg: "HS256" })
      .setSubject(testUser.id)
      .setIssuedAt()
      .setExpirationTime("15m")
      .sign(secret);
  };

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("allows an OWNER to see all active projects", async () => {
    userFindUnique.mockResolvedValue(testUser);
    membershipFindUnique.mockResolvedValue(createMembership("OWNER"));

    const projects = [
      { id: "project-1", name: "Website Redesign" },
      { id: "project-2", name: "Mobile App" },
    ];

    projectFindMany.mockResolvedValue(projects);
    projectCount.mockResolvedValue(2);

    const token = await createToken();

    const response = await request(app)
      .get(`/organizations/${organizationId}/projects`)
      .set("Authorization", `Bearer ${token}`);

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      projects,
      totalCount: 2,
      page: 1,
      limit: 10,
      totalPages: 1,
    });

    expect(projectFindMany).toHaveBeenCalledWith({
      where: {
        organizationId,
        deletedAt: null,
      },
      skip: 0,
      take: 10,
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    });

    expect(projectCount).toHaveBeenCalledWith({
      where: {
        organizationId,
        deletedAt: null,
      },
    });
  });

  it("allows a MANAGER to see all active projects", async () => {
    userFindUnique.mockResolvedValue(testUser);
    membershipFindUnique.mockResolvedValue(createMembership("MANAGER"));

    projectFindMany.mockResolvedValue([]);
    projectCount.mockResolvedValue(0);

    const token = await createToken();

    const response = await request(app)
      .get(`/organizations/${organizationId}/projects`)
      .set("Authorization", `Bearer ${token}`);

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      projects: [],
      totalCount: 0,
      page: 1,
      limit: 10,
      totalPages: 0,
    });

    expect(projectFindMany).toHaveBeenCalledWith({
      where: {
        organizationId,
        deletedAt: null,
      },
      skip: 0,
      take: 10,
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    });

    expect(projectCount).toHaveBeenCalledWith({
      where: {
        organizationId,
        deletedAt: null,
      },
    });
  });

  it("restricts a DEVELOPER to assigned active projects", async () => {
    userFindUnique.mockResolvedValue(testUser);
    membershipFindUnique.mockResolvedValue(createMembership("DEVELOPER"));

    const projects = [{ id: "project-1", name: "Website Redesign" }];

    projectFindMany.mockResolvedValue(projects);
    projectCount.mockResolvedValue(1);

    const token = await createToken();

    const response = await request(app)
      .get(`/organizations/${organizationId}/projects`)
      .set("Authorization", `Bearer ${token}`);

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      projects,
      totalCount: 1,
      page: 1,
      limit: 10,
      totalPages: 1,
    });

    expect(projectFindMany).toHaveBeenCalledWith({
      where: {
        organizationId,
        deletedAt: null,
        assignments: {
          some: {
            membershipId: "test-membership-id",
          },
        },
      },
      skip: 0,
      take: 10,
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    });

    expect(projectCount).toHaveBeenCalledWith({
      where: {
        organizationId,
        deletedAt: null,
        assignments: {
          some: {
            membershipId: "test-membership-id",
          },
        },
      },
    });
  });
});

describe("GET /organizations/:organizationId/projects/:projectId", () => {
  const organizationId = "test-organization-id";
  const projectId = "test-project-id";

  const testUser = {
    id: "test-user-id",
    name: "Test User",
    email: "test@example.com",
    memberships: [],
  };

  const createMembership = (
    role: "OWNER" | "MANAGER" | "DEVELOPER" | "CLIENT",
  ) => ({
    id: "test-membership-id",
    userId: testUser.id,
    organizationId,
    role,
    joinedAt: new Date(),
    organization: {
      id: organizationId,
      name: "Test Organization",
      deletedAt: null,
    },
  });

  const createToken = async () => {
    const secret = new TextEncoder().encode(process.env.JWT_SECRET!);

    return new SignJWT({})
      .setProtectedHeader({ alg: "HS256" })
      .setSubject(testUser.id)
      .setIssuedAt()
      .setExpirationTime("15m")
      .sign(secret);
  };

  const testProject = {
    id: projectId,
    name: "Website Redesign",
    description: "Redesign the company website",
    status: "ACTIVE",
    budget: "10000",
    organizationId,
    deletedAt: null,
    createdAt: new Date("2026-01-01T10:00:00.000Z"),
    updatedAt: new Date("2026-01-02T10:00:00.000Z"),
    assignments: [],
  };

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("allows an OWNER to retrieve a project without an assignment", async () => {
    userFindUnique.mockResolvedValue(testUser);
    membershipFindUnique.mockResolvedValue(createMembership("OWNER"));
    projectFindFirst.mockResolvedValue(testProject);

    const token = await createToken();

    const response = await request(app)
      .get(`/organizations/${organizationId}/projects/${projectId}`)
      .set("Authorization", `Bearer ${token}`);

    expect(response.status).toBe(200);
    expect(response.body.project.id).toBe(projectId);

    expect(projectFindFirst).toHaveBeenCalledWith({
      where: {
        id: projectId,
        organizationId,
        deletedAt: null,
      },
    });
  });

  it("allows a MANAGER to retrieve a project without an assignment", async () => {
    userFindUnique.mockResolvedValue(testUser);
    membershipFindUnique.mockResolvedValue(createMembership("MANAGER"));
    projectFindFirst.mockResolvedValue(testProject);

    const token = await createToken();

    const response = await request(app)
      .get(`/organizations/${organizationId}/projects/${projectId}`)
      .set("Authorization", `Bearer ${token}`);

    expect(response.status).toBe(200);
    expect(response.body.project.id).toBe(projectId);
  });

  it("returns 404 when a DEVELOPER is not assigned to the project", async () => {
    userFindUnique.mockResolvedValue(testUser);
    membershipFindUnique.mockResolvedValue(createMembership("DEVELOPER"));
    projectFindFirst.mockResolvedValue(null);

    const token = await createToken();

    const response = await request(app)
      .get(`/organizations/${organizationId}/projects/${projectId}`)
      .set("Authorization", `Bearer ${token}`);

    expect(response.status).toBe(404);
  });

  it("allows a DEVELOPER to retrieve an assigned project", async () => {
    userFindUnique.mockResolvedValue(testUser);
    membershipFindUnique.mockResolvedValue(createMembership("DEVELOPER"));

    projectFindFirst.mockResolvedValue({
      ...testProject,
      assignments: [
        {
          membershipId: "test-membership-id",
        },
      ],
    });

    const token = await createToken();

    const response = await request(app)
      .get(`/organizations/${organizationId}/projects/${projectId}`)
      .set("Authorization", `Bearer ${token}`);

    expect(response.status).toBe(200);
    expect(response.body.project.id).toBe(projectId);
  });

  it("returns 404 when the project belongs to another organization", async () => {
    userFindUnique.mockResolvedValue(testUser);
    membershipFindUnique.mockResolvedValue(createMembership("OWNER"));

    // The database query finds no project within this organization.
    projectFindFirst.mockResolvedValue(null);

    const token = await createToken();

    const response = await request(app)
      .get(`/organizations/${organizationId}/projects/${projectId}`)
      .set("Authorization", `Bearer ${token}`);

    expect(response.status).toBe(404);
  });

  it("allows a CLIENT to retrieve an assigned project", async () => {
    userFindUnique.mockResolvedValue(testUser);
    membershipFindUnique.mockResolvedValue(createMembership("CLIENT"));
    projectFindFirst.mockResolvedValue(testProject);

    const token = await createToken();

    const response = await request(app)
      .get(`/organizations/${organizationId}/projects/${projectId}`)
      .set("Authorization", `Bearer ${token}`);

    expect(response.status).toBe(200);
    expect(response.body.project.id).toBe(projectId);

    expect(projectFindFirst).toHaveBeenCalledWith({
      where: {
        id: projectId,
        organizationId,
        deletedAt: null,
        assignments: {
          some: {
            membershipId: "test-membership-id",
          },
        },
      },
    });
  });

  it("returns 404 when a CLIENT is not assigned to the project", async () => {
    userFindUnique.mockResolvedValue(testUser);
    membershipFindUnique.mockResolvedValue(createMembership("CLIENT"));
    projectFindFirst.mockResolvedValue(null);

    const token = await createToken();

    const response = await request(app)
      .get(`/organizations/${organizationId}/projects/${projectId}`)
      .set("Authorization", `Bearer ${token}`);

    expect(response.status).toBe(404);
  });
});

describe("PATCH /organizations/:organizationId/projects/:projectId", () => {
  const testUser = {
    id: "test-user-id",
    name: "Test User",
    email: "test@example.com",
    memberships: [],
  };

  const organizationId = "test-organization-id";
  const projectId = "test-project-id";

  const createMembership = (role: "OWNER" | "MANAGER" | "DEVELOPER") => ({
    id: "test-membership-id",
    userId: testUser.id,
    organizationId,
    role,
    joinedAt: new Date(),
    organization: {
      id: organizationId,
      name: "Test Organization",
      deletedAt: null,
    },
  });

  const createToken = async () => {
    const secret = new TextEncoder().encode(process.env.JWT_SECRET!);

    return new SignJWT({})
      .setProtectedHeader({ alg: "HS256" })
      .setSubject(testUser.id)
      .setIssuedAt()
      .setExpirationTime("15m")
      .sign(secret);
  };

  const existingProject = {
    id: projectId,
    name: "Website Redesign",
    description: "Redesign the company website",
    budget: "10000",
    status: "ACTIVE",
    startDate: null,
    dueDate: null,
    organizationId,
    deletedAt: null,
    createdAt: new Date("2026-01-01T10:00:00.000Z"),
    updatedAt: new Date("2026-01-02T10:00:00.000Z"),
  };

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("allows an OWNER to update a project", async () => {
    userFindUnique.mockResolvedValue(testUser);
    membershipFindUnique.mockResolvedValue(createMembership("OWNER"));
    projectFindFirst.mockResolvedValue(existingProject);

    const updatedProject = {
      ...existingProject,
      name: "Updated Website Redesign",
      updatedAt: new Date("2026-01-03T10:00:00.000Z"),
    };
    projectUpdate.mockResolvedValue(updatedProject);

    const token = await createToken();

    const response = await request(app)
      .patch(`/organizations/${organizationId}/projects/${projectId}`)
      .set("Authorization", `Bearer ${token}`)
      .send({ name: "Updated Website Redesign" });

    expect(response.status).toBe(200);
    expect(response.body.project.name).toBe("Updated Website Redesign");
    expect(projectFindFirst).toHaveBeenCalledWith({
      where: {
        id: projectId,
        organizationId,
        deletedAt: null,
      },
    });
    expect(projectUpdate).toHaveBeenCalledWith({
      where: { id: projectId },
      data: {
        name: "Updated Website Redesign",
        budget: undefined,
      },
    });
  });

  it("allows a MANAGER to update a project", async () => {
    userFindUnique.mockResolvedValue(testUser);
    membershipFindUnique.mockResolvedValue(createMembership("MANAGER"));
    projectFindFirst.mockResolvedValue(existingProject);
    projectUpdate.mockResolvedValue({
      ...existingProject,
      status: "ON_HOLD",
    });

    const token = await createToken();

    const response = await request(app)
      .patch(`/organizations/${organizationId}/projects/${projectId}`)
      .set("Authorization", `Bearer ${token}`)
      .send({ status: "ON_HOLD" });

    expect(response.status).toBe(200);
    expect(response.body.project.status).toBe("ON_HOLD");
    expect(projectUpdate).toHaveBeenCalledOnce();
  });

  it("returns 403 when a DEVELOPER tries to update a project", async () => {
    userFindUnique.mockResolvedValue(testUser);
    membershipFindUnique.mockResolvedValue(createMembership("DEVELOPER"));

    const token = await createToken();

    const response = await request(app)
      .patch(`/organizations/${organizationId}/projects/${projectId}`)
      .set("Authorization", `Bearer ${token}`)
      .send({ name: "Updated Website Redesign" });

    expect(response.status).toBe(403);
    expect(projectFindFirst).not.toHaveBeenCalled();
    expect(projectUpdate).not.toHaveBeenCalled();
  });

  it("returns 400 when the update data is invalid", async () => {
    userFindUnique.mockResolvedValue(testUser);
    membershipFindUnique.mockResolvedValue(createMembership("OWNER"));

    const token = await createToken();

    const response = await request(app)
      .patch(`/organizations/${organizationId}/projects/${projectId}`)
      .set("Authorization", `Bearer ${token}`)
      .send({ name: "A" });

    expect(response.status).toBe(400);
    expect(response.body.message).toBe("Invalid project data");
    expect(projectFindFirst).not.toHaveBeenCalled();
    expect(projectUpdate).not.toHaveBeenCalled();
  });

  it("returns 404 when the project does not belong to the organization", async () => {
    userFindUnique.mockResolvedValue(testUser);
    membershipFindUnique.mockResolvedValue(createMembership("OWNER"));
    projectFindFirst.mockResolvedValue(null);

    const token = await createToken();

    const response = await request(app)
      .patch(`/organizations/${organizationId}/projects/${projectId}`)
      .set("Authorization", `Bearer ${token}`)
      .send({ name: "Updated Website Redesign" });

    expect(response.status).toBe(404);
    expect(projectUpdate).not.toHaveBeenCalled();
  });
});

describe("Project assignment integration", () => {
  const testUser = {
    id: "test-user-id",
    name: "Test User",
    email: "test@example.com",
    memberships: [],
  };

  const organizationId = "11111111-1111-4111-8111-111111111111";
  const projectId = "22222222-2222-4222-8222-222222222222";
  const membershipId = "33333333-3333-4333-8333-333333333333";

  const createMembership = (role: "OWNER" | "MANAGER" | "DEVELOPER") => ({
    id: "actor-membership-id",
    userId: testUser.id,
    organizationId,
    role,
    joinedAt: new Date(),
    organization: {
      id: organizationId,
      name: "Test Organization",
      deletedAt: null,
    },
  });

  const createToken = async () => {
    const secret = new TextEncoder().encode(process.env.JWT_SECRET!);

    return new SignJWT({})
      .setProtectedHeader({ alg: "HS256" })
      .setSubject(testUser.id)
      .setIssuedAt()
      .setExpirationTime("15m")
      .sign(secret);
  };

  const existingProject = {
    id: projectId,
    name: "Website Redesign",
    organizationId,
    deletedAt: null,
  };

  const targetMembership = {
    id: membershipId,
    userId: "target-user-id",
    organizationId,
    role: "DEVELOPER",
  };

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("allows an OWNER to assign a member to a project", async () => {
    userFindUnique.mockResolvedValue(testUser);
    membershipFindUnique.mockResolvedValue(createMembership("OWNER"));
    projectFindFirst.mockResolvedValue(existingProject);
    membershipFindFirst.mockResolvedValue(targetMembership);

    const assignment = {
      id: "test-assignment-id",
      projectId,
      membershipId,
      assignedAt: new Date("2026-01-03T10:00:00.000Z"),
    };
    projectAssignmentCreate.mockResolvedValue(assignment);

    const token = await createToken();
    const response = await request(app)
      .post(
        `/organizations/${organizationId}/projects/${projectId}/assignments`,
      )
      .set("Authorization", `Bearer ${token}`)
      .send({ membershipId });

    expect(response.status).toBe(201);
    expect(response.body.assignment).toEqual({
      ...assignment,
      assignedAt: assignment.assignedAt.toISOString(),
    });
    expect(projectAssignmentCreate).toHaveBeenCalledWith({
      data: { projectId, membershipId },
    });
  });

  it("returns 409 when the member is already assigned", async () => {
    userFindUnique.mockResolvedValue(testUser);
    membershipFindUnique.mockResolvedValue(createMembership("OWNER"));
    projectFindFirst.mockResolvedValue(existingProject);
    membershipFindFirst.mockResolvedValue(targetMembership);
    projectAssignmentCreate.mockRejectedValue({ code: "P2002" });

    const token = await createToken();
    const response = await request(app)
      .post(
        `/organizations/${organizationId}/projects/${projectId}/assignments`,
      )
      .set("Authorization", `Bearer ${token}`)
      .send({ membershipId });

    expect(response.status).toBe(409);
  });

  it("returns 404 when the target membership is not in the organization", async () => {
    userFindUnique.mockResolvedValue(testUser);
    membershipFindUnique.mockResolvedValue(createMembership("OWNER"));
    projectFindFirst.mockResolvedValue(existingProject);
    membershipFindFirst.mockResolvedValue(null);

    const token = await createToken();
    const response = await request(app)
      .post(
        `/organizations/${organizationId}/projects/${projectId}/assignments`,
      )
      .set("Authorization", `Bearer ${token}`)
      .send({ membershipId });

    expect(response.status).toBe(404);
    expect(projectAssignmentCreate).not.toHaveBeenCalled();
  });

  it("returns 403 when a DEVELOPER tries to assign a member", async () => {
    userFindUnique.mockResolvedValue(testUser);
    membershipFindUnique.mockResolvedValue(createMembership("DEVELOPER"));

    const token = await createToken();
    const response = await request(app)
      .post(
        `/organizations/${organizationId}/projects/${projectId}/assignments`,
      )
      .set("Authorization", `Bearer ${token}`)
      .send({ membershipId });

    expect(response.status).toBe(403);
    expect(projectFindFirst).not.toHaveBeenCalled();
    expect(projectAssignmentCreate).not.toHaveBeenCalled();
  });

  it("allows an OWNER to remove a member from a project", async () => {
    userFindUnique.mockResolvedValue(testUser);
    membershipFindUnique.mockResolvedValue(createMembership("OWNER"));
    projectFindFirst.mockResolvedValue(existingProject);
    membershipFindFirst.mockResolvedValue(targetMembership);
    projectAssignmentFindUnique.mockResolvedValue({
      projectId,
      membershipId,
    });
    projectAssignmentDelete.mockResolvedValue({ projectId, membershipId });

    const token = await createToken();
    const response = await request(app)
      .delete(
        `/organizations/${organizationId}/projects/${projectId}/assignments/${membershipId}`,
      )
      .set("Authorization", `Bearer ${token}`);

    expect(response.status).toBe(200);
    expect(projectAssignmentDelete).toHaveBeenCalledWith({
      where: {
        projectId_membershipId: { projectId, membershipId },
      },
    });
  });

  it("returns 404 when the assignment does not exist", async () => {
    userFindUnique.mockResolvedValue(testUser);
    membershipFindUnique.mockResolvedValue(createMembership("OWNER"));
    projectFindFirst.mockResolvedValue(existingProject);
    membershipFindFirst.mockResolvedValue(targetMembership);
    projectAssignmentFindUnique.mockResolvedValue(null);

    const token = await createToken();
    const response = await request(app)
      .delete(
        `/organizations/${organizationId}/projects/${projectId}/assignments/${membershipId}`,
      )
      .set("Authorization", `Bearer ${token}`);

    expect(response.status).toBe(404);
    expect(projectAssignmentDelete).not.toHaveBeenCalled();
  });

  it("returns 403 when a DEVELOPER tries to remove an assignment", async () => {
    userFindUnique.mockResolvedValue(testUser);
    membershipFindUnique.mockResolvedValue(createMembership("DEVELOPER"));

    const token = await createToken();
    const response = await request(app)
      .delete(
        `/organizations/${organizationId}/projects/${projectId}/assignments/${membershipId}`,
      )
      .set("Authorization", `Bearer ${token}`);

    expect(response.status).toBe(403);
    expect(projectFindFirst).not.toHaveBeenCalled();
    expect(projectAssignmentDelete).not.toHaveBeenCalled();
  });
});
