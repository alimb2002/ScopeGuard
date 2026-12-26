import { describe, it, expect } from "vitest";
import { AppError } from "./app-error.js";

describe("AppError", () => {
  it("should create an error with the correct status code and message", () => {
    const error = new AppError(404, "Project not found");

    expect(error).toBeInstanceOf(Error);
    expect(error).toBeInstanceOf(AppError);
    expect(error.name).toBe("AppError");
    expect(error.statusCode).toBe(404);
    expect(error.message).toBe("Project not found");
  });

  it("should store validation details when provided", () => {
    const details = {
      name: ["Name must contain at least 2 characters"],
    };

    const error = new AppError(400, "Invalid project data", details);

    expect(error.statusCode).toBe(400);
    expect(error.details).toEqual(details);
  });

  it("should allow errors without additional details", () => {
    const error = new AppError(401, "Authentication required");

    expect(error.details).toBeUndefined();
  });
});
