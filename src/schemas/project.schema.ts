import { z } from "zod";

export const createProjectSchema = z
  .object({
    name: z.string().trim().min(2).max(150),
    description: z.string().trim().max(2000).optional(),
    budget: z
      .string()
      .regex(/^\d+(\.\d{1,2})?$/)
      .optional(),
    startDate: z.coerce.date().optional(),
    dueDate: z.coerce.date().optional(),
  })
  .refine(
    (data) =>
      !data.startDate || !data.dueDate || data.dueDate >= data.startDate,
    {
      message: "Due date cannot be earlier than start date",
      path: ["dueDate"],
    },
  );

export const updateProjectSchema = z
  .object({
    name: z.string().trim().min(2).max(150).optional(),
    description: z.string().trim().max(2000).optional(),
    budget: z
      .string()
      .regex(/^\d+(\.\d{1,2})?$/)
      .optional(),
    status: z
      .enum(["PLANNING", "ACTIVE", "ON_HOLD", "COMPLETED", "CANCELLED"])
      .optional(),
    startDate: z.coerce.date().optional(),
    dueDate: z.coerce.date().optional(),
  })
  .strict()
  .refine((data) => Object.keys(data).length > 0, {
    message: "At least one field must be provided",
  })
  .refine(
    (data) =>
      !data.startDate || !data.dueDate || data.dueDate >= data.startDate,
    {
      message: "Due date cannot be earlier than start date",
      path: ["dueDate"],
    },
  );

export const assignProjectMemberSchema = z.object({
  membershipId: z.string().uuid(),
});
