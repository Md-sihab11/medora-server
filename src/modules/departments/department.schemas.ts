import { z } from "zod";

const imageUrl = z.string().url().refine(
  (value) => value.startsWith("https://"),
  "Image URL must use HTTPS"
).nullable().optional();

const departmentFields = {
  name: z.string().trim().min(2).max(100),
  slug: z.string().trim().min(2).max(120).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
  description: z.string().trim().max(1000).default(""),
  imageUrl,
};

export const createDepartmentSchema = z.object(departmentFields).strict();
export const updateDepartmentSchema = z.object({
  name: departmentFields.name.optional(),
  slug: departmentFields.slug.optional(),
  description: z.string().trim().max(1000).optional(),
  imageUrl,
  isActive: z.boolean().optional(),
}).strict().refine((value) => Object.keys(value).length > 0, "Provide at least one field to update");
