import { describe, it, expect } from "vitest";
import {
  createProjectSchema,
  updateProjectSchema,
  assignProjectMemberSchema,
} from "./project.schema.js";

describe("createProjectSchema", () => {
  it("accepts valid project data", () => {
    const result = createProjectSchema.safeParse({
      name: "Website Redesign",
      budget: "1500.50",
      startDate: "2026-12-20",
      dueDate: "2026-12-25",
    });

    expect(result.success).toBe(true);
  });

  it("rejects a name that is too short", () => {
    const result = createProjectSchema.safeParse({
      name: "A",
    });

    expect(result.success).toBe(false);
  });

  it("rejects an invalid budget format", () => {
    const result = createProjectSchema.safeParse({
      name: "Website Redesign",
      budget: "1500.999",
    });

    expect(result.success).toBe(false);
  });

  it("rejects a due date earlier than the start date", () => {
    const result = createProjectSchema.safeParse({
      name: "Website Redesign",
      startDate: "2026-12-25",
      dueDate: "2026-12-20",
    });

    expect(result.success).toBe(false);
  });
});

describe("updateProjectSchema", () => {
  it("accepts a partial update", () => {
    const result = updateProjectSchema.safeParse({
      status: "ACTIVE",
    });

    expect(result.success).toBe(true);
  });

  it("rejects an empty object", () => {
    const result = updateProjectSchema.safeParse({});

    expect(result.success).toBe(false);
  });

  it("rejects unknown fields", () => {
    const result = updateProjectSchema.safeParse({
      organizationId: "some-id",
    });

    expect(result.success).toBe(false);
  });

  it("rejects invalid date order", () => {
    const result = updateProjectSchema.safeParse({
      startDate: "2026-12-25",
      dueDate: "2026-12-20",
    });

    expect(result.success).toBe(false);
  });
});

describe("assignProjectMemberSchema", () => {
  it("accepts a valid membership UUID", () => {
    const result = assignProjectMemberSchema.safeParse({
      membershipId: "b9584d32-397c-4d9e-9875-b1b5498269a7",
    });

    expect(result.success).toBe(true);
  });

  it("rejects an invalid membership UUID", () => {
    const result = assignProjectMemberSchema.safeParse({
      membershipId: "invalid-id",
    });

    expect(result.success).toBe(false);
  });
});
