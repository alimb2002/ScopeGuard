import { describe, it, expect, vi } from "vitest";
import type { Request, Response, NextFunction } from "express";
import { errorHandler } from "./error.middleware.js";
import { AppError } from "../utils/app-error.js";

describe("errorHandler", () => {
  function createResponse() {
    const res = {
      status: vi.fn().mockReturnThis(),
      json: vi.fn().mockReturnThis(),
    };

    return res;
  }

  it("should handle AppError with its status code and message", () => {
    const req = {} as Request;
    const res = createResponse();
    const next = vi.fn() as NextFunction;

    const error = new AppError(404, "Project not found");

    errorHandler(error, req, res as unknown as Response, next);

    expect(res.status).toHaveBeenCalledWith(404);
    expect(res.json).toHaveBeenCalledWith({
      message: "Project not found",
    });
  });

  it("should include validation details when available", () => {
    const req = {} as Request;
    const res = createResponse();
    const next = vi.fn() as NextFunction;

    const details = {
      name: ["Name is too short"],
    };

    const error = new AppError(400, "Invalid project data", details);

    errorHandler(error, req, res as unknown as Response, next);

    expect(res.status).toHaveBeenCalledWith(400);
    expect(res.json).toHaveBeenCalledWith({
      message: "Invalid project data",
      errors: details,
    });
  });

  it("should return 500 for unexpected errors", () => {
    const req = {} as Request;
    const res = createResponse();
    const next = vi.fn() as NextFunction;

    const error = new Error("Database connection failed");

    errorHandler(error, req, res as unknown as Response, next);

    expect(res.status).toHaveBeenCalledWith(500);
    expect(res.json).toHaveBeenCalledWith({
      message: "Internal server error",
    });
  });
});
